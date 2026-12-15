/**
 * The PHOTOS backup (a zip) for photos.yaml: two progress photos with a pose each, dated a month
 * apart, as tiny valid JPEGs. Merge-imported on top of the SEED backup, so it carries only photo
 * rows and the files. EMULATOR ONLY, like the other fixtures.
 */
import { addPhoto } from '@/db/progressPhotos';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { exportBackup } from '@/db/backup';
import { buildBackupZip } from '@/db/backupZip';

/** A 1x1 JPEG (decodes everywhere). */
const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

export const PHOTOS = [
  { id: 'seedphoto1', date: '2026-11-01', pose: 'front' },
  { id: 'seedphoto2', date: '2026-12-01', pose: 'front' },
] as const;

export function tinyJpeg(): Uint8Array {
  return Uint8Array.from(atob(TINY_JPEG_BASE64), (ch) => ch.charCodeAt(0));
}

export async function buildPhotosZip(db: Db): Promise<Uint8Array> {
  await migrateDb(db);
  for (const p of PHOTOS) await addPhoto(db, { id: p.id, date: p.date, file: `progress-photos/${p.id}.jpg`, pose: p.pose });
  const backup = { ...(await exportBackup(db)), exportedAt: '2026-12-01T00:00:00.000Z' };
  // The merge import must not touch what the SEED backup set up: keep to the photo rows.
  const only = { ...backup, tables: { progress_photos: backup.tables.progress_photos }, deleted: [] };
  return buildBackupZip(
    only,
    PHOTOS.map((p) => ({ name: `progress-photos/${p.id}.jpg`, bytes: tinyJpeg() })),
  );
}
