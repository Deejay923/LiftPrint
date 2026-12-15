/** Progress photo rows (stage 7c). The image files are src/lib/progressPhotos.ts's business. */
import { nowIso } from '@/lib/dates';
import { progressPhotoId } from '@/lib/progressPhotos';

import { restoreRows, snapshotRows, type RowGroup } from './undo';
import type { Db } from './types';

export interface ProgressPhoto {
  id: string;
  date: string;
  /** `progress-photos/<id>.jpg` */
  file: string;
  pose: string | null;
  note: string | null;
}

const COLS = `id, date, file, pose, note`;

/** Newest first; photos of one day by when they were added. */
export async function listPhotos(db: Db): Promise<ProgressPhoto[]> {
  return db.getAllAsync<ProgressPhoto>(`SELECT ${COLS} FROM progress_photos ORDER BY date DESC, created_at DESC, id DESC`);
}

export async function getPhoto(db: Db, id: string): Promise<ProgressPhoto | null> {
  return db.getFirstAsync<ProgressPhoto>(`SELECT ${COLS} FROM progress_photos WHERE id = ?`, id);
}

export async function photoSummary(db: Db): Promise<{ count: number; newest: ProgressPhoto | null }> {
  const count = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM progress_photos`);
  const newest = await db.getFirstAsync<ProgressPhoto>(
    `SELECT ${COLS} FROM progress_photos ORDER BY date DESC, created_at DESC, id DESC LIMIT 1`,
  );
  return { count: count?.n ?? 0, newest };
}

export async function addPhoto(
  db: Db,
  photo: { id: string; date: string; file: string; pose?: string | null; note?: string | null },
): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO progress_photos (id, date, file, pose, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    photo.id,
    photo.date,
    photo.file,
    photo.pose ?? null,
    photo.note?.trim() ? photo.note.trim() : null,
    now,
    now,
  );
}

export async function updatePhoto(
  db: Db,
  id: string,
  patch: { date: string; pose: string | null; note: string | null },
): Promise<void> {
  await db.runAsync(
    `UPDATE progress_photos SET date = ?, pose = ?, note = ?, updated_at = ? WHERE id = ?`,
    patch.date,
    patch.pose,
    patch.note?.trim() ? patch.note.trim() : null,
    nowIso(),
    id,
  );
}

/**
 * Deletes the row at once and returns what undo needs. The file stays: the launch sweep removes it
 * later, once the tombstone is older than SWEEP_AFTER_MS, so Undo never needs a file back.
 */
export async function deletePhotoRow(db: Db, id: string): Promise<RowGroup[]> {
  const snapshot: RowGroup[] = [{ table: 'progress_photos', rows: await snapshotRows(db, 'progress_photos', 'id', [id]) }];
  await db.runAsync(`DELETE FROM progress_photos WHERE id = ?`, id);
  return snapshot;
}

export const restorePhotoRows = restoreRows;

/** A photo deleted in the app keeps its file this long, so Undo never needs the file back. */
export const SWEEP_AFTER_MS = 10 * 60 * 1000;

/**
 * Which of `files` (names as listed in the photos folder) the sweep may delete: every file whose
 * row is gone, unless a tombstone younger than SWEEP_AFTER_MS says it was just deleted (Undo may
 * still bring the row back). A file with no row and no tombstone (photos a Replace import didn't
 * bring back, or an add that crashed before its row was saved) is a body photo nobody can see or
 * delete in the app, so it goes too. Names this app didn't make are never returned.
 */
export async function sweepableFiles(db: Db, files: readonly string[], now: Date = new Date()): Promise<string[]> {
  const out: string[] = [];
  for (const file of files) {
    const id = progressPhotoId(file);
    if (!id) continue;
    const row = await db.getFirstAsync(`SELECT 1 AS x FROM progress_photos WHERE id = ?`, id);
    if (row) continue;
    const tomb = await db.getFirstAsync<{ deleted_at: string }>(
      `SELECT deleted_at FROM deleted_rows WHERE tbl = 'progress_photos' AND key = ?`,
      id,
    );
    const at = tomb ? Date.parse(tomb.deleted_at) : NaN;
    // An unreadable time protects nothing: the row is gone either way.
    if (Number.isFinite(at) && now.getTime() - at < SWEEP_AFTER_MS) continue;
    out.push(file);
  }
  return out;
}
