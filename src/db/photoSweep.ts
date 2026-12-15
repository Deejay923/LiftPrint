import { deletePhoto, listExercisePhotoFiles } from '@/lib/photos';
import { deleteProgressPhotoFile, listProgressPhotoFiles } from '@/lib/progressPhotos';

import { sweepableFiles } from './progressPhotos';
import type { Db } from './types';

/**
 * Deletes photo files no row points at any more: progress photos whose row is gone (once Undo can
 * no longer bring it back, see sweepableFiles) and exercise photos no exercise uses. Runs at launch
 * and after every import, so a Replace never leaves body photos behind that the app can't show.
 * Returns how many files it deleted.
 */
export async function sweepPhotoFiles(db: Db): Promise<number> {
  const progress = await sweepableFiles(db, listProgressPhotoFiles());
  for (const f of progress) deleteProgressPhotoFile(f);

  const used = new Set(
    (await db.getAllAsync<{ photo_uri: string }>(`SELECT photo_uri FROM exercises WHERE photo_uri IS NOT NULL`)).map(
      (r) => r.photo_uri,
    ),
  );
  const exercise = listExercisePhotoFiles().filter((f) => !used.has(f));
  for (const f of exercise) deletePhoto(f);

  return progress.length + exercise.length;
}
