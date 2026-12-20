/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import {
  addPhoto,
  deletePhotoRow,
  getPhoto,
  listPhotos,
  photoSummary,
  restorePhotoRows,
  sweepableFiles,
  SWEEP_AFTER_MS,
  updatePhoto,
} from '../progressPhotos';
import { migrateDb, SCHEMA_VERSION } from '../schema';

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

const photo = (id: string, date: string, extra: { pose?: string; note?: string } = {}) => ({
  id,
  date,
  file: `progress-photos/${id}.jpg`,
  ...extra,
});

describe('migration to v10', () => {
  it('adds the pose column to a v9 database and keeps the rows', async () => {
    const db = await freshDb();
    await db.execAsync(`ALTER TABLE progress_photos RENAME TO pp_new; PRAGMA user_version = 9;`);
    await db.execAsync(
      `CREATE TABLE progress_photos (id TEXT PRIMARY KEY NOT NULL, date TEXT NOT NULL, file TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL); DROP TABLE pp_new;`,
    );
    await db.runAsync(`INSERT INTO progress_photos VALUES ('a', '2026-12-01', 'progress-photos/a.jpg', 'hi', 'x', 'x')`);
    await migrateDb(db);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(13);
    expect(await getPhoto(db, 'a')).toEqual({ id: 'a', date: '2026-12-01', file: 'progress-photos/a.jpg', pose: null, note: 'hi' });
  });

  it('survives a launch that added the column but crashed before saving the version', async () => {
    const db = await freshDb();
    await db.execAsync(`PRAGMA user_version = 9`);
    await migrateDb(db); // the column is already there
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(SCHEMA_VERSION);
  });
});

describe('progress photo rows', () => {
  it('adds, lists newest first, updates and summarises', async () => {
    const db = await freshDb();
    await addPhoto(db, photo('a', '2026-11-01', { pose: 'front' }));
    await addPhoto(db, photo('b', '2026-12-01', { note: '  morning  ' }));
    expect((await listPhotos(db)).map((p) => p.id)).toEqual(['b', 'a']);
    expect((await getPhoto(db, 'b'))!.note).toBe('morning');
    await updatePhoto(db, 'a', { date: '2026-12-05', pose: 'side', note: '' });
    expect(await getPhoto(db, 'a')).toMatchObject({ date: '2026-12-05', pose: 'side', note: null });
    const s = await photoSummary(db);
    expect(s.count).toBe(2);
    expect(s.newest!.id).toBe('a');
  });

  it('reports no photos', async () => {
    expect(await photoSummary(await freshDb())).toEqual({ count: 0, newest: null });
  });

  it('delete returns a snapshot that undo restores, tombstone included', async () => {
    const db = await freshDb();
    await addPhoto(db, photo('a', '2026-11-01', { pose: 'back', note: 'n' }));
    const snapshot = await deletePhotoRow(db, 'a');
    expect(await listPhotos(db)).toEqual([]);
    expect(await db.getAllAsync(`SELECT tbl, key FROM deleted_rows`)).toEqual([{ tbl: 'progress_photos', key: 'a' }]);
    await restorePhotoRows(db, snapshot);
    expect(await getPhoto(db, 'a')).toMatchObject({ pose: 'back', note: 'n', file: 'progress-photos/a.jpg' });
    expect(await db.getAllAsync(`SELECT * FROM deleted_rows`)).toEqual([]);
  });

  it('round-trips through a backup, and an old backup without pose still imports', async () => {
    const db = await freshDb();
    await addPhoto(db, photo('a', '2026-11-01', { pose: 'front' }));
    const backup = parseBackup(JSON.stringify(await exportBackup(db)));
    const other = await freshDb();
    await importBackup(other, backup, 'replace');
    expect(await getPhoto(other, 'a')).toMatchObject({ pose: 'front' });

    const old = JSON.parse(JSON.stringify(backup)) as { tables: { progress_photos: Record<string, unknown>[] } };
    for (const r of old.tables.progress_photos) delete r.pose;
    const third = await freshDb();
    await importBackup(third, parseBackup(JSON.stringify(old)), 'replace');
    expect(await getPhoto(third, 'a')).toMatchObject({ pose: null });
  });
});

describe('sweepableFiles', () => {
  const NOW = new Date('2026-12-14T12:00:00.000Z');
  const tomb = (db: Awaited<ReturnType<typeof freshDb>>, key: string, at: Date) =>
    db.runAsync(`INSERT OR REPLACE INTO deleted_rows (tbl, key, deleted_at) VALUES ('progress_photos', ?, ?)`, key, at.toISOString());
  const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

  it('deletes a file whose row is gone and whose tombstone is 10 minutes old, not younger', async () => {
    const db = await freshDb();
    await tomb(db, 'old', minutesAgo(10));
    await tomb(db, 'young', new Date(NOW.getTime() - SWEEP_AFTER_MS + 1000));
    const files = ['progress-photos/old.jpg', 'progress-photos/young.jpg'];
    expect(await sweepableFiles(db, files, NOW)).toEqual(['progress-photos/old.jpg']);
  });

  it('keeps a file that has a row, even if an old tombstone exists', async () => {
    const db = await freshDb();
    await addPhoto(db, photo('a', '2026-11-01'));
    await tomb(db, 'a', minutesAgo(60)); // a stale tombstone left by an import
    expect(await sweepableFiles(db, ['progress-photos/a.jpg'], NOW)).toEqual([]);
  });

  it('deletes a file with no row and no tombstone (photos a Replace import did not bring back)', async () => {
    const db = await freshDb();
    expect(await sweepableFiles(db, ['progress-photos/orphan.jpg'], NOW)).toEqual(['progress-photos/orphan.jpg']);
  });

  it('never returns names this app did not make', async () => {
    const db = await freshDb();
    await tomb(db, '..', minutesAgo(60));
    await tomb(db, 'x', minutesAgo(60));
    const files = ['progress-photos/../SQLite/fitness.db', '../x.jpg', 'exercise-photos/x.jpg', 'progress-photos/x.png', 'progress-photos/a/b.jpg'];
    expect(await sweepableFiles(db, files, NOW)).toEqual([]);
  });

  it('sweeps the file of a photo that was deleted through the app once the window has passed', async () => {
    const db = await freshDb();
    await addPhoto(db, photo('a', '2026-11-01'));
    await deletePhotoRow(db, 'a');
    expect(await sweepableFiles(db, ['progress-photos/a.jpg'], new Date())).toEqual([]);
    expect(await sweepableFiles(db, ['progress-photos/a.jpg'], new Date(Date.now() + SWEEP_AFTER_MS + 1000))).toEqual(['progress-photos/a.jpg']);
  });
});
