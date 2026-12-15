/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { sweepPhotoFiles } from '../photoSweep';
import { addPhoto, deletePhotoRow, SWEEP_AFTER_MS } from '../progressPhotos';
import { migrateDb } from '../schema';

const mockFiles = new Set<string>();

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
jest.mock('@/lib/progressPhotos', () => ({
  ...jest.requireActual<object>('@/lib/progressPhotos'),
  listProgressPhotoFiles: () => [...mockFiles].filter((f) => f.startsWith('progress-photos/')),
  deleteProgressPhotoFile: (name: string) => void mockFiles.delete(name),
}));
jest.mock('@/lib/photos', () => ({
  ...jest.requireActual<object>('@/lib/photos'),
  listExercisePhotoFiles: () => [...mockFiles].filter((f) => f.startsWith('exercise-photos/')),
  deletePhoto: (name: string) => void mockFiles.delete(name),
}));

const file = (id: string) => `progress-photos/${id}.jpg`;

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('sweepPhotoFiles', () => {
  beforeEach(() => mockFiles.clear());

  it('deletes progress photo files with no row, except ones Undo may still need', async () => {
    const db = await freshDb();
    await addPhoto(db, { id: 'kept', date: '2026-12-01', file: file('kept') });
    await addPhoto(db, { id: 'gone', date: '2026-12-01', file: file('gone') });
    await addPhoto(db, { id: 'fresh', date: '2026-12-01', file: file('fresh') });
    await deletePhotoRow(db, 'gone');
    await deletePhotoRow(db, 'fresh');
    // 'gone' was deleted a while ago, 'fresh' just now; 'orphan' and 'spike' never had a row here.
    await db.runAsync(
      `UPDATE deleted_rows SET deleted_at = ? WHERE key = 'gone'`,
      new Date(Date.now() - SWEEP_AFTER_MS - 1000).toISOString(),
    );
    for (const id of ['kept', 'gone', 'fresh', 'orphan', 'spike']) mockFiles.add(file(id));

    expect(await sweepPhotoFiles(db)).toBe(3);
    expect([...mockFiles].sort()).toEqual([file('fresh'), file('kept')]);
  });

  it('deletes exercise photo files no exercise points at', async () => {
    const db = await freshDb();
    const ex = await db.getFirstAsync<{ id: string }>(`SELECT id FROM exercises LIMIT 1`);
    await db.runAsync(`UPDATE exercises SET photo_uri = 'exercise-photos/used.jpg' WHERE id = ?`, ex!.id);
    mockFiles.add('exercise-photos/used.jpg');
    mockFiles.add('exercise-photos/stale.jpg');

    expect(await sweepPhotoFiles(db)).toBe(1);
    expect([...mockFiles]).toEqual(['exercise-photos/used.jpg']);
  });
});
