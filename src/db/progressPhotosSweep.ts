import { deleteProgressPhotoFile, listProgressPhotoFiles } from '@/lib/progressPhotos';

import { sweepableFiles } from './progressPhotos';
import type { Db } from './types';

/**
 * Runs once per launch: deletes the files of photos whose row was deleted a while ago (G6). Undo
 * works within seconds of a delete, so the file is only removed later and never has to come back.
 * Files with no row and no tombstone are kept on purpose (see sweepableFiles).
 */
export async function sweepProgressPhotos(db: Db): Promise<number> {
  const files = listProgressPhotoFiles();
  // TEMPORARY (stage 7c): a body photo left on the dev Pixel by the step 2 spike. It has no row or
  // tombstone, so the rule above would keep it. Remove this line after 7c ships.
  const doomed = [...(await sweepableFiles(db, files)), ...files.filter((f) => f === 'progress-photos/spike.jpg')];
  for (const f of doomed) deleteProgressPhotoFile(f);
  return doomed.length;
}
