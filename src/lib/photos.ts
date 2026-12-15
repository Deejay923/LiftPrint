import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

/**
 * Your own exercise photos (machine setup, seat position). The picked image is copied into the
 * app's document directory and only its relative name is stored (exercises.photo_uri), so the
 * path survives app updates. Backups keep the name but not the image (Profile → Backup says so).
 */
const DIR = 'exercise-photos';

export class PhotoPermissionError extends Error {}

/**
 * Only names pickPhoto makes are trusted: photo_uri can come from an imported backup, and a name
 * like "../SQLite/app.db" must never be opened or deleted.
 */
export const EXERCISE_PHOTO_RE = /^exercise-photos\/[A-Za-z0-9_-]+\.jpg$/;

/** The file URI for a stored name that matches `re` and exists, or null. Shared with progress photos. */
export function storedFileUri(name: string | null | undefined, re: RegExp): string | null {
  if (!name || !re.test(name)) return null;
  try {
    const f = new File(Paths.document, name);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

/** Deletes a stored file whose name matches `re`. Missing files and unsafe names are ignored. */
export function deleteStoredFile(name: string | null | undefined, re: RegExp): void {
  if (!name || !re.test(name)) return;
  try {
    const f = new File(Paths.document, name);
    if (f.exists) f.delete();
  } catch {
    // Best effort: an orphaned file costs a little space, nothing else.
  }
}

/** The file URI for a stored name, or null. */
export function photoUri(name: string | null | undefined): string | null {
  return storedFileUri(name, EXERCISE_PHOTO_RE);
}

/** Opens the camera or the gallery; returns the stored name, or null if cancelled. */
export async function pickPhoto(source: 'camera' | 'library', exerciseId: string): Promise<string | null> {
  const perm =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new PhotoPermissionError(
      source === 'camera'
        ? 'Camera access is off for LiftPrint. Turn it on in Android Settings → Apps → LiftPrint → Permissions.'
        : 'Photo access is off for LiftPrint. Turn it on in Android Settings → Apps → LiftPrint → Permissions.',
    );
  }
  // No crop step: Android's cropper can't be skipped and locks to one shape, which cut most of a
  // portrait photo. The exercise page sizes the frame to the photo instead.
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;

  new Directory(Paths.document, DIR).create({ idempotent: true, intermediates: true });
  const safe = exerciseId.replace(/[^a-zA-Z0-9-]/g, '_');
  const name = `${DIR}/${safe}-${Date.now()}.jpg`;
  await new File(result.assets[0].uri).copy(new File(Paths.document, name));
  return name;
}

/** Removes a stored photo file. Missing files are fine. */
export function deletePhoto(name: string | null | undefined): void {
  deleteStoredFile(name, EXERCISE_PHOTO_RE);
}
