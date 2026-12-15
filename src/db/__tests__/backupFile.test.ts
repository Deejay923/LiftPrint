/**
 * @jest-environment node
 */
import { strFromU8, strToU8, zipSync } from 'fflate';

import { createTestDb } from '@/test/nodeDb';

import { exportBackup } from '../backup';
import { photoBackupSummary, pickAndImportBackup, saveBackupToFolder, shareBackup } from '../backupFile';
import { BACKUP_JSON, readBackupZip } from '../backupZip';
import { addPhoto, listPhotos } from '../progressPhotos';
import { migrateDb } from '../schema';
import type { Db } from '../types';

/** An in-memory phone: path -> bytes. */
const mockFs = new Map<string, Uint8Array>();
const mockWrites: string[] = [];
let mockFailWrite: string | null = null;
let mockPicked: string | null = null;
const mockShared: { uri: string; mime: string }[] = [];

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () => (mockPicked ? { canceled: false, assets: [{ uri: mockPicked }] } : { canceled: true }),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: async (uri: string, o: { mimeType: string }) => void mockShared.push({ uri, mime: o.mimeType }),
}));
jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { path: string }).path)).join('/');
  class File {
    path: string;
    constructor(...parts: unknown[]) {
      this.path = join(parts);
    }
    get name() {
      return this.path.split('/').pop()!;
    }
    get uri() {
      return this.path;
    }
    get exists() {
      return mockFs.has(this.path);
    }
    get size() {
      return mockFs.get(this.path)?.length ?? 0;
    }
    create() {
      mockFs.set(this.path, new Uint8Array(0));
    }
    delete() {
      mockFs.delete(this.path);
    }
    async write(data: string | Uint8Array) {
      if (mockFailWrite && this.path.includes(mockFailWrite)) throw new Error('disk full');
      mockWrites.push(this.path);
      mockFs.set(this.path, typeof data === 'string' ? new TextEncoder().encode(data) : data);
    }
    async bytes() {
      return mockFs.get(this.path)!;
    }
  }
  class Directory {
    path: string;
    constructor(...parts: unknown[]) {
      this.path = join(parts);
    }
    get name() {
      return this.path.split('/').pop()!;
    }
    create() {}
    createFile(name: string) {
      return new File(this.path, name);
    }
    static async pickDirectoryAsync() {
      return new Directory('picked', 'Documents');
    }
  }
  return { File, Directory, Paths: { document: 'doc', cache: 'cache' } };
});

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

const jpeg = (n: number, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * seed) % 256);

async function withPhoto(db: Db, id: string, bytes = jpeg(2000)) {
  mockFs.set(`doc/progress-photos/${id}.jpg`, bytes);
  await addPhoto(db, { id, date: '2026-12-01', file: `progress-photos/${id}.jpg`, pose: 'front' });
}

beforeEach(() => {
  mockFs.clear();
  mockWrites.length = 0;
  mockShared.length = 0;
  mockFailWrite = null;
  mockPicked = null;
});

describe('export', () => {
  it('writes plain JSON by default, even when photos exist', async () => {
    const db = await freshDb();
    await withPhoto(db, 'a');
    await shareBackup(db);
    expect(mockShared).toHaveLength(1);
    expect(mockShared[0].mime).toBe('application/json');
    expect(mockShared[0].uri).toMatch(/fitness-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(strFromU8(mockFs.get(mockShared[0].uri)!)).app).toBe('fitness-app');
  });

  it('with Include photos shares a zip holding backup.json and the photos that exist', async () => {
    const db = await freshDb();
    const photo = jpeg(3000, 3);
    await withPhoto(db, 'a', photo);
    await addPhoto(db, { id: 'missing', date: '2026-12-02', file: 'progress-photos/missing.jpg' }); // no file on this phone
    await shareBackup(db, true);
    expect(mockShared[0].mime).toBe('application/zip');
    expect(mockShared[0].uri).toMatch(/\.zip$/);
    const out = readBackupZip(mockFs.get(mockShared[0].uri)!);
    expect(out.files.map((f) => f.name)).toEqual(['progress-photos/a.jpg']);
    expect(Array.from(out.files[0].bytes)).toEqual(Array.from(photo));
    expect(out.backup.tables.progress_photos).toHaveLength(2);
  });

  it('saves to the picked folder the same way, with the zip name and bytes', async () => {
    const db = await freshDb();
    await withPhoto(db, 'a');
    const saved = await saveBackupToFolder(db, true);
    expect(saved!.file).toMatch(/\.zip$/);
    expect(saved!.folder).toBe('Documents');
    const out = readBackupZip(mockFs.get(`picked/Documents/${saved!.file}`)!);
    expect(out.files).toHaveLength(1);
  });

  it('falls back to JSON when there is nothing to include', async () => {
    const db = await freshDb();
    await shareBackup(db, true);
    expect(mockShared[0].mime).toBe('application/json');
  });

  it('sums the photos that exist for the switch label', async () => {
    const db = await freshDb();
    expect(await photoBackupSummary(db)).toEqual({ count: 0, bytes: 0 });
    await withPhoto(db, 'a', jpeg(1500));
    await withPhoto(db, 'b', jpeg(500));
    await addPhoto(db, { id: 'gone', date: '2026-12-02', file: 'progress-photos/gone.jpg' });
    await db.runAsync(
      `INSERT INTO exercises (id, name, primary_muscle, equipment, log_type, load_type, photo_uri, created_at, updated_at)
       VALUES ('e', 'e', 'chest', 'barbell', 'weight_reps', 'total', 'exercise-photos/e.jpg', 'x', 'x')`,
    );
    mockFs.set('doc/exercise-photos/e.jpg', jpeg(100));
    expect(await photoBackupSummary(db)).toEqual({ count: 3, bytes: 2100 });
  });
});

describe('import', () => {
  async function zipOf(source: Db, files: Record<string, Uint8Array>) {
    const backup = await exportBackup(source);
    return zipSync({ [BACKUP_JSON]: strToU8(JSON.stringify(backup)), ...files });
  }

  it('imports the rows, then writes the photo files (a zip), and still reads a plain JSON backup', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    mockFs.clear();
    const target = await freshDb();
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, await zipOf(source, { 'progress-photos/a.jpg': jpeg(50, 5) }));
    const res = await pickAndImportBackup(target, 'replace');
    expect(res).toMatchObject({ photosRestored: 1, photosFailed: 0 });
    expect((await listPhotos(target)).map((p) => p.id)).toEqual(['a']);
    expect(Array.from(mockFs.get('doc/progress-photos/a.jpg')!)).toEqual(Array.from(jpeg(50, 5)));

    mockPicked = 'cache/in.json';
    mockFs.set(mockPicked, strToU8(JSON.stringify(await exportBackup(source))));
    const again = await pickAndImportBackup(await freshDb(), 'replace');
    expect(again).toMatchObject({ photosRestored: 0, photosFailed: 0 });
  });

  it('Replace overwrites an existing photo file, Merge keeps it', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    const zip = await zipOf(source, { 'progress-photos/a.jpg': jpeg(40, 9) });
    const target = await freshDb();
    mockFs.set('doc/progress-photos/a.jpg', jpeg(10, 2));
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, zip);

    expect(await pickAndImportBackup(target, 'merge')).toMatchObject({ photosRestored: 0 });
    expect(mockFs.get('doc/progress-photos/a.jpg')!.length).toBe(10);

    expect(mockFs.has('cache/in.zip')).toBe(false); // the picker's cache copy is removed
    mockFs.set(mockPicked, zip);
    expect(await pickAndImportBackup(target, 'replace')).toMatchObject({ photosRestored: 1 });
    expect(Array.from(mockFs.get('doc/progress-photos/a.jpg')!)).toEqual(Array.from(jpeg(40, 9)));
  });

  it('writes no file when the rows fail to import (a workout in progress)', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    const zip = await zipOf(source, { 'progress-photos/a.jpg': jpeg(40) });
    const target = await freshDb();
    await target.runAsync(`INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at) VALUES ('w', 'w', 'x', '2026-12-14', 'active', 'x', 'x')`);
    mockFs.clear();
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, zip);
    await expect(pickAndImportBackup(target, 'replace')).rejects.toThrow(/Finish or discard/);
    expect(mockFs.has('doc/progress-photos/a.jpg')).toBe(false);
    expect(mockWrites).toEqual([]);
  });

  it('keeps the imported rows when one photo file cannot be written', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    await withPhoto(source, 'b');
    const zip = await zipOf(source, { 'progress-photos/a.jpg': jpeg(40), 'progress-photos/b.jpg': jpeg(41) });
    const target = await freshDb();
    mockFs.clear();
    mockFailWrite = 'a.jpg';
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, zip);
    expect(await pickAndImportBackup(target, 'replace')).toMatchObject({ photosRestored: 1, photosFailed: 1 });
    expect(await listPhotos(target)).toHaveLength(2);
    // No empty or cut-off file is left behind: the photo shows the placeholder instead.
    expect(mockFs.has('doc/progress-photos/a.jpg')).toBe(false);
  });

  it('writes only the photos the imported rows point at', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    const zip = await zipOf(source, { 'progress-photos/a.jpg': jpeg(40), 'progress-photos/stray.jpg': jpeg(40) });
    mockFs.clear();
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, zip);
    await pickAndImportBackup(await freshDb(), 'replace');
    expect(mockFs.has('doc/progress-photos/stray.jpg')).toBe(false);
    expect(mockFs.has('doc/progress-photos/a.jpg')).toBe(true);
  });

  it('Merge writes no file for a row it skipped because it was deleted on this phone', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    const zip = await zipOf(source, { 'progress-photos/a.jpg': jpeg(40) });
    const target = await freshDb();
    await withPhoto(target, 'a');
    await target.runAsync(`DELETE FROM progress_photos WHERE id = 'a'`);
    mockFs.clear();
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, zip);
    expect(await pickAndImportBackup(target, 'merge')).toMatchObject({ photosRestored: 0 });
    expect(await listPhotos(target)).toHaveLength(0);
    expect(mockFs.has('doc/progress-photos/a.jpg')).toBe(false);
  });

  it('removes the picked cache copy even when it cannot be read', async () => {
    mockPicked = 'cache/in.zip';
    mockFs.set(mockPicked, jpeg(10));
    const File = jest.requireMock<{ File: { prototype: { bytes: () => Promise<Uint8Array> } } }>('expo-file-system').File;
    const spy = jest.spyOn(File.prototype, 'bytes').mockRejectedValueOnce(new Error('io'));
    await expect(pickAndImportBackup(await freshDb(), 'merge')).rejects.toThrow('io');
    expect(mockFs.has('cache/in.zip')).toBe(false);
    spy.mockRestore();
  });

  it('Replace removes the photo files of rows the backup does not bring back', async () => {
    const source = await freshDb();
    await withPhoto(source, 'a');
    const json = strToU8(JSON.stringify(await exportBackup(source)));
    const target = await freshDb();
    await withPhoto(target, 'a');
    await withPhoto(target, 'local');
    const listed = jest.requireMock<{ Directory: { prototype: object } }>('expo-file-system').Directory.prototype;
    Object.defineProperty(listed, 'exists', { configurable: true, get: () => true });
    Object.defineProperty(listed, 'list', {
      configurable: true,
      value(this: { path: string }) {
        const File = jest.requireMock<{ File: new (p: string) => unknown }>('expo-file-system').File;
        return [...mockFs.keys()].filter((k) => k.startsWith(`${this.path}/`)).map((k) => new File(k));
      },
    });
    try {
      mockPicked = 'cache/in.json';
      mockFs.set(mockPicked, json);
      await pickAndImportBackup(target, 'replace');
      expect(mockFs.has('doc/progress-photos/a.jpg')).toBe(true);
      expect(mockFs.has('doc/progress-photos/local.jpg')).toBe(false);
    } finally {
      delete (listed as { exists?: unknown }).exists;
      delete (listed as { list?: unknown }).list;
    }
  });

  it('returns null when the user cancels the picker', async () => {
    expect(await pickAndImportBackup(await freshDb(), 'merge')).toBeNull();
  });
});
