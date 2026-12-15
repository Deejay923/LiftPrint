/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { addPhoto, deletePhotoRow, SWEEP_AFTER_MS } from '../progressPhotos';
import { sweepProgressPhotos } from '../progressPhotosSweep';
import { migrateDb } from '../schema';

const mockFiles = new Set<string>();

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
jest.mock('@/lib/progressPhotos', () => ({
  ...jest.requireActual<object>('@/lib/progressPhotos'),
  listProgressPhotoFiles: () => [...mockFiles],
  deleteProgressPhotoFile: (name: string) => void mockFiles.delete(name),
}));

const file = (id: string) => `progress-photos/${id}.jpg`;

describe('sweepProgressPhotos', () => {
  beforeEach(() => mockFiles.clear());

  it('deletes only files whose row was deleted long ago, plus the step-2 spike photo', async () => {
    const db = createTestDb();
    await migrateDb(db);
    await addPhoto(db, { id: 'kept', date: '2026-12-01', file: file('kept') });
    await addPhoto(db, { id: 'gone', date: '2026-12-01', file: file('gone') });
    await addPhoto(db, { id: 'fresh', date: '2026-12-01', file: file('fresh') });
    await deletePhotoRow(db, 'gone');
    await deletePhotoRow(db, 'fresh');
    // 'gone' was deleted a while ago, 'fresh' just now.
    await db.runAsync(
      `UPDATE deleted_rows SET deleted_at = ? WHERE key = 'gone'`,
      new Date(Date.now() - SWEEP_AFTER_MS - 1000).toISOString(),
    );
    for (const id of ['kept', 'gone', 'fresh', 'orphan', 'spike']) mockFiles.add(file(id));

    expect(await sweepProgressPhotos(db)).toBe(2);
    expect([...mockFiles].sort()).toEqual([file('fresh'), file('kept'), file('orphan')]);
  });
});
