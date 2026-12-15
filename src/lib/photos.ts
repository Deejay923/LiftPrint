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

/** Names (`<dir>/<file>`) of the files in a folder of the document directory that match `re`. */
export function listStoredFiles(dir: string, re: RegExp): string[] {
  try {
    const folder = new Directory(Paths.document, dir);
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((e): e is File => e instanceof File)
      .map((f) => `${dir}/${f.name}`)
      .filter((name) => re.test(name));
  } catch {
    return [];
  }
}

/** Names of the exercise photo files on this phone (safe names only). */
export function listExercisePhotoFiles(): string[] {
  return listStoredFiles(DIR, EXERCISE_PHOTO_RE);
}

/** The file URI for a stored name, or null. */
export function photoUri(name: string | null | undefined): string | null {
  return storedFileUri(name, EXERCISE_PHOTO_RE);
}

/**
 * Asks for the camera or photo permission, then opens the camera or the gallery. Returns the picked
 * image's cache uri, or null if cancelled. Shared with progress photos.
 */
export async function pickImage(source: 'camera' | 'library', quality: number): Promise<string | null> {
  const perm =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    const what = source === 'camera' ? 'Camera' : 'Photo';
    throw new PhotoPermissionError(`${what} access is off for LiftPrint. Turn it on in Android Settings → Apps → LiftPrint → Permissions.`);
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0].uri;
}

/** "file:///a/b%20c" and "file:/a/b c" -> "/a/b c", so two uris of one folder compare equal. */
const filePath = (uri: string): string => decodeURIComponent(uri).replace(/^file:\/*/, '/');

/**
 * Deletes a temporary file, but only one inside the app's cache: a picked uri must never lead to
 * deleting the user's original photo from the gallery.
 */
export function deleteCacheFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    if (!filePath(uri).startsWith(filePath(Paths.cache.uri))) return;
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // A leftover cache file is cleared with the app's cache.
  }
}

/** Opens the camera or the gallery; returns the stored name, or null if cancelled. */
export async function pickPhoto(source: 'camera' | 'library', exerciseId: string): Promise<string | null> {
  // No crop step: Android's cropper can't be skipped and locks to one shape, which cut most of a
  // portrait photo. The exercise page sizes the frame to the photo instead.
  const picked = await pickImage(source, 0.7);
  if (!picked) return null;

  new Directory(Paths.document, DIR).create({ idempotent: true, intermediates: true });
  const safe = exerciseId.replace(/[^a-zA-Z0-9-]/g, '_');
  const name = `${DIR}/${safe}-${Date.now()}.jpg`;
  try {
    await new File(picked).copy(new File(Paths.document, name));
  } finally {
    // The picker's copy in the cache isn't needed once the photo is stored.
    deleteCacheFile(picked);
  }
  return name;
}

/** Removes a stored photo file. Missing files are fine. */
export function deletePhoto(name: string | null | undefined): void {
  deleteStoredFile(name, EXERCISE_PHOTO_RE);
}
