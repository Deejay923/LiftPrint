/**
 * Progress photos (stage 7c). The image is a JPEG in the app's document directory named after its
 * row (`progress-photos/<id>.jpg`), so a backup that brings the row back also brings the photo
 * back, and a photo file whose row is gone is only ever deleted by the launch sweep (db/progressPhotos).
 * Photos stay on the phone unless a backup is made with "Include photos".
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { daysBetween } from '@/lib/dates';
import { deleteStoredFile, PhotoPermissionError, storedFileUri } from '@/lib/photos';

export const PROGRESS_DIR = 'progress-photos';
/** Only names made here are trusted: a file name can come from an imported backup. */
export const PROGRESS_NAME_RE = /^progress-photos\/[A-Za-z0-9_-]+\.jpg$/;
/** The photo's longest side after saving, and the JPEG quality (about 150-300 KB a photo). */
export const MAX_EDGE = 1440;
export const JPEG_QUALITY = 0.7;

export type Pose = 'front' | 'side' | 'back';
export const POSES: { label: string; value: Pose }[] = [
  { label: 'Front', value: 'front' },
  { label: 'Side', value: 'side' },
  { label: 'Back', value: 'back' },
];
export const poseLabel = (pose: string | null | undefined): string | null =>
  POSES.find((p) => p.value === pose)?.label ?? null;

export const PHOTO_PRIVACY_NOTE =
  "Photos stay on this phone. They're only in a backup if you switch on Include photos.";
export const MISSING_PHOTO_NOTE = "This photo isn't on this phone. Import a backup that includes photos.";

export const progressPhotoName = (id: string): string => `${PROGRESS_DIR}/${id}.jpg`;
export const isProgressPhotoName = (name: string): boolean => PROGRESS_NAME_RE.test(name);
/** The row id a photo file name stands for, or null for a name this app didn't make. */
export function progressPhotoId(name: string): string | null {
  const m = /^progress-photos\/([A-Za-z0-9_-]+)\.jpg$/.exec(name);
  return m ? m[1] : null;
}

/** The file URI of a stored photo, or null when the file isn't on this phone. */
export function progressPhotoUri(name: string | null | undefined): string | null {
  return storedFileUri(name, PROGRESS_NAME_RE);
}

export function deleteProgressPhotoFile(name: string | null | undefined): void {
  deleteStoredFile(name, PROGRESS_NAME_RE);
}

/** Names of the photo files in the app's document directory (safe names only). */
export function listProgressPhotoFiles(): string[] {
  try {
    const dir = new Directory(Paths.document, PROGRESS_DIR);
    if (!dir.exists) return [];
    return dir
      .list()
      .filter((e): e is File => e instanceof File)
      .map((f) => `${PROGRESS_DIR}/${f.name}`)
      .filter(isProgressPhotoName);
  } catch {
    return [];
  }
}

/** Opens the camera or the gallery. Returns the picked image's uri, or null if cancelled. */
export async function pickProgressImage(source: 'camera' | 'library'): Promise<string | null> {
  const perm =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new PhotoPermissionError(
      source === 'camera'
        ? 'Camera access is off for LiftPrint. Turn it on in Android Settings → Apps → LiftPrint → Permissions.'
        : 'Photo access is off for LiftPrint. Turn it on in Android Settings → Apps → LiftPrint → Permissions.',
    );
  }
  // quality 1: the picker doesn't compress, the one JPEG pass happens below.
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0].uri;
}

/**
 * Shrinks the picked image (decoded already small, so a 50 MP photo can't run out of memory),
 * saves one JPEG as `progress-photos/<id>.jpg`, then deletes the picker's and the manipulator's
 * cache files so no full-size copy of a body photo lingers. Returns the stored name.
 */
export async function saveProgressImage(sourceUri: string, id: string): Promise<string> {
  const name = progressPhotoName(id);
  const temps = [sourceUri];
  try {
    const context = ImageManipulator.manipulate(sourceUri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE });
    const ref = await context.renderAsync();
    const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY });
    temps.push(saved.uri);
    new Directory(Paths.document, PROGRESS_DIR).create({ idempotent: true, intermediates: true });
    const target = new File(Paths.document, name);
    if (target.exists) target.delete();
    new File(saved.uri).copy(target);
    return name;
  } finally {
    for (const uri of temps) {
      try {
        const f = new File(uri);
        if (f.exists) f.delete();
      } catch {
        // A leftover cache file is cleared with the app's cache.
      }
    }
  }
}

/* ───────── Compare ───────── */

export interface PhotoLite {
  id: string;
  date: string;
  pose: string | null;
}

/**
 * The photos compare opens with: the oldest and the newest of the pose that was photographed most
 * recently and has at least 2 photos; with no such pose, the oldest and newest of any pose.
 * Null when there are fewer than 2 photos. `photos` can be in any order.
 */
export function defaultPair<P extends PhotoLite>(photos: readonly P[]): [P, P] | null {
  if (photos.length < 2) return null;
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const byPose = new Map<string, P[]>();
  for (const p of sorted) {
    const key = p.pose ?? '';
    const list = byPose.get(key);
    if (list) list.push(p);
    else byPose.set(key, [p]);
  }
  let best: P[] | null = null;
  for (const [key, list] of byPose) {
    // A photo without a pose isn't "the same pose" as another one without: those fall back below.
    if (key === '' || list.length < 2) continue;
    if (!best || list[list.length - 1].date > best[best.length - 1].date) best = list;
  }
  const pool = best ?? sorted;
  return [pool[0], pool[pool.length - 1]];
}

/** "42 days apart" for two photo dates. */
export function daysApart(a: string, b: string): string {
  const n = Math.abs(daysBetween(a, b));
  return n === 0 ? 'Same day' : n === 1 ? '1 day apart' : `${n} days apart`;
}
