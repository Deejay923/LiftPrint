/**
 * @jest-environment node
 */
import { strToU8, zipSync } from 'fflate';

import { BackupError, BACKUP_APP_ID, type Backup } from '../backup';
import { BACKUP_JSON, buildBackupZip, isBackupPhotoName, isZip, readBackupZip, referencedPhotoNames } from '../backupZip';
import { SCHEMA_VERSION } from '../schema';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));

const backup = (tables: Backup['tables'] = {}): Backup => ({
  app: BACKUP_APP_ID,
  schemaVersion: SCHEMA_VERSION,
  exportedAt: '2026-12-14T00:00:00.000Z',
  tables,
});
const jpeg = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7) % 256);
const json = (b: Backup) => strToU8(JSON.stringify(b));

describe('backup zip', () => {
  it('round-trips backup.json and the photos byte for byte', () => {
    const b = backup({ progress_photos: [{ id: 'a', file: 'progress-photos/a.jpg' }] });
    const photo = jpeg(5000);
    const zip = buildBackupZip(b, [
      { name: 'progress-photos/a.jpg', bytes: photo },
      { name: 'exercise-photos/bench-1.jpg', bytes: jpeg(10) },
    ]);
    expect(isZip(zip)).toBe(true);
    const out = readBackupZip(zip);
    expect(out.backup).toEqual(b);
    expect(out.files.map((f) => f.name).sort()).toEqual(['exercise-photos/bench-1.jpg', 'progress-photos/a.jpg']);
    expect(Array.from(out.files.find((f) => f.name === 'progress-photos/a.jpg')!.bytes)).toEqual(Array.from(photo));
  });

  it('stores photos without compressing them but deflates backup.json', () => {
    const big = backup({ settings: Array.from({ length: 500 }, (_, i) => ({ key: `k${i}`, value: 'x'.repeat(50) })) });
    const photo = jpeg(20_000);
    const zip = buildBackupZip(big, [{ name: 'progress-photos/a.jpg', bytes: photo }]);
    expect(zip.length).toBeLessThan(json(big).length + photo.length);
    expect(zip.length).toBeGreaterThan(photo.length); // the photo is stored as is
  });

  it('does not write unsafe names into a zip, and tells a JSON backup from a zip', () => {
    const zip = buildBackupZip(backup(), [{ name: '../evil.jpg', bytes: jpeg(3) }]);
    expect(readBackupZip(zip).files).toEqual([]);
    expect(isZip(json(backup()))).toBe(false);
    expect(isZip(new Uint8Array(0))).toBe(false);
  });

  it('leaves out `..`, absolute and foreign names when reading', () => {
    const evil = zipSync({
      [BACKUP_JSON]: json(backup()),
      '../evil.jpg': jpeg(3),
      '/abs.jpg': jpeg(3),
      'progress-photos/../x.jpg': jpeg(3),
      'progress-photos/sub/y.jpg': jpeg(3),
      'progress-photos/z.png': jpeg(3),
      'notes.txt': jpeg(3),
      'progress-photos/ok.jpg': jpeg(3),
    });
    expect(readBackupZip(evil).files.map((f) => f.name)).toEqual(['progress-photos/ok.jpg']);
  });

  it('refuses a zip that unpacks past the cap, before unpacking it', () => {
    const zip = zipSync({ [BACKUP_JSON]: json(backup()), 'progress-photos/a.jpg': jpeg(600) });
    expect(() => readBackupZip(zip, 500)).toThrow(/too big/);
    expect(readBackupZip(zip, 1_000_000).files).toHaveLength(1);
  });

  it('needs a backup.json, and rejects a zip of something else', () => {
    expect(() => readBackupZip(zipSync({ 'progress-photos/a.jpg': jpeg(3) }))).toThrow(BackupError);
    expect(() => readBackupZip(zipSync({ [BACKUP_JSON]: strToU8('{"app":"other","tables":{}}') }))).toThrow(/isn't a backup/);
    expect(() => readBackupZip(Uint8Array.from([0x50, 0x4b, 1, 2, 3, 4, 5]))).toThrow(BackupError);
  });
});

describe('photo names', () => {
  it('accepts only names the app makes', () => {
    expect(isBackupPhotoName('progress-photos/a-1_B.jpg')).toBe(true);
    expect(isBackupPhotoName('exercise-photos/bench-1700000000000.jpg')).toBe(true);
    for (const bad of ['../a.jpg', 'a.jpg', 'progress-photos/../a.jpg', 'SQLite/fitness.db', 'progress-photos/a.jpg/..']) {
      expect(isBackupPhotoName(bad)).toBe(false);
    }
  });

  it('lists the names the rows point at, safe ones only, once each', () => {
    const names = referencedPhotoNames(
      backup({
        progress_photos: [
          { file: 'progress-photos/a.jpg' },
          { file: 'progress-photos/a.jpg' },
          { file: '../x.jpg' },
        ],
        exercises: [{ photo_uri: 'exercise-photos/b.jpg' }, { photo_uri: null }, { photo_uri: 'exercise-photos/../c.jpg' }],
      }),
    );
    expect(names.sort()).toEqual(['exercise-photos/b.jpg', 'progress-photos/a.jpg']);
  });
});
