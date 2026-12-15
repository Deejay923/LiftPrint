/**
 * @jest-environment node
 */
import { importBackup } from '@/db/backup';
import { readBackupZip } from '@/db/backupZip';
import { listPhotos } from '@/db/progressPhotos';
import { migrateDb } from '@/db/schema';
import { expectMatchesBinaryFixture } from '@/test/fixtureFile';
import { createTestDb } from '@/test/nodeDb';
import { buildPhotosZip, PHOTOS, tinyJpeg } from '@/test/photosData';

/**
 * The PHOTOS backup photos.yaml merge-imports. Regenerate after a schema or fixture change with:
 *   UPDATE_FIXTURES=1 npx jest src/test
 */
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
jest.mock('@/lib/id', () => ({ newId: () => 'unused' }));

const content = (bytes: Uint8Array) => {
  const { backup, files } = readBackupZip(bytes);
  // The export time is fixed; the rows carry the build time, which varies.
  const rows = (backup.tables.progress_photos ?? []).map((r) => ({ id: r.id, date: r.date, file: r.file, pose: r.pose }));
  return { rows, files: files.map((f) => [f.name, Array.from(f.bytes)]).sort() };
};

describe('PHOTOS backup', () => {
  it('matches the committed Maestro fixture', async () => {
    expectMatchesBinaryFixture('liftprint-PHOTOS-backup.zip', await buildPhotosZip(createTestDb()), content);
  });

  it('holds two posed photos with their files, and merge-imports as two rows', async () => {
    const zip = await buildPhotosZip(createTestDb());
    const { backup, files } = readBackupZip(zip);
    expect(files.map((f) => f.name).sort()).toEqual(PHOTOS.map((p) => `progress-photos/${p.id}.jpg`));
    expect(Array.from(files[0].bytes)).toEqual(Array.from(tinyJpeg()));
    const db = createTestDb();
    await migrateDb(db);
    await importBackup(db, backup, 'merge');
    expect((await listPhotos(db)).map((p) => [p.id, p.date, p.pose])).toEqual([
      ['seedphoto2', '2026-12-01', 'front'],
      ['seedphoto1', '2026-11-01', 'front'],
    ]);
  });
});
