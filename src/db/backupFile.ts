import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { strFromU8 } from 'fflate';

import { toLocalDate } from '@/lib/dates';

import { exportBackup, importBackup, parseBackup, type Backup, type ImportMode, type ImportResult } from './backup';
import {
  buildBackupZip,
  isZip,
  readBackupZip,
  referencedPhotoNames,
  type BackupFile,
} from './backupZip';
import { sweepPhotoFiles } from './photoSweep';
import type { Db } from './types';
import { logError } from '@/lib/errorLog';

/** What a backup export writes: JSON, or a zip when the photos come along. */
interface Payload {
  name: string;
  mime: string;
  data: string | Uint8Array;
}

/** Lets the screen paint its busy state before a blocking zip/unzip (it freezes JS for ~60 ms per MB). */
const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 50));

/** The photo names this phone's rows point at (safe names only, each once). */
async function photoNamesInDb(db: Db): Promise<string[]> {
  return referencedPhotoNames({
    tables: {
      progress_photos: await db.getAllAsync<Record<string, unknown>>(`SELECT file FROM progress_photos`),
      exercises: await db.getAllAsync<Record<string, unknown>>(`SELECT photo_uri FROM exercises WHERE photo_uri IS NOT NULL`),
    },
  });
}

/** The files among `names` that are on this phone. A file we can't open just isn't counted. */
function existingFiles(names: readonly string[]): { name: string; file: File }[] {
  const out: { name: string; file: File }[] = [];
  for (const name of names) {
    try {
      const file = new File(Paths.document, name);
      if (file.exists) out.push({ name, file });
    } catch {
      // Skipped.
    }
  }
  return out;
}

/** Reads the photo files a backup would carry: referenced by a row and present on this phone. */
async function readPhotoFiles(names: readonly string[]): Promise<BackupFile[]> {
  const out: BackupFile[] = [];
  for (const { name, file } of existingFiles(names)) {
    try {
      out.push({ name, bytes: await file.bytes() });
    } catch {
      // A file we can't read just isn't in the backup.
    }
  }
  return out;
}

/** How many photos "Include photos" would add, and how big they are (for the switch's label). */
export async function photoBackupSummary(db: Db): Promise<{ count: number; bytes: number }> {
  const files = existingFiles(await photoNamesInDb(db));
  return { count: files.length, bytes: files.reduce((sum, f) => sum + (f.file.size ?? 0), 0) };
}

/**
 * Deletes backups left in the cache by earlier shares (and the copy of a picked backup). A zip can
 * hold body photos, so it shouldn't sit in the cache; runs at launch and before each share.
 */
export function clearCachedBackups(): void {
  try {
    for (const entry of new Directory(Paths.cache).list()) {
      if (entry instanceof File && /^fitness-backup-/.test(entry.name)) entry.delete();
    }
  } catch {
    // Best effort: the OS clears the cache eventually.
  }
}

async function buildPayload(db: Db, includePhotos: boolean): Promise<Payload> {
  const backup = await exportBackup(db);
  const stamp = toLocalDate();
  if (includePhotos) {
    const files = await readPhotoFiles(referencedPhotoNames(backup));
    if (files.length > 0) {
      await yieldFrame();
      return { name: `fitness-backup-${stamp}.zip`, mime: 'application/zip', data: buildBackupZip(backup, files) };
    }
  }
  return { name: `fitness-backup-${stamp}.json`, mime: 'application/json', data: JSON.stringify(backup) };
}

/** Writes a backup to the cache dir and opens the share sheet (Drive, email…). */
export async function shareBackup(db: Db, includePhotos = false): Promise<void> {
  clearCachedBackups();
  const payload = await buildPayload(db, includePhotos);
  const file = new File(Paths.cache, payload.name);
  if (file.exists) file.delete();
  file.create();
  // write() is async in expo-file-system 58: without the await the share sheet could open before
  // the file was complete and hand over an empty or cut-off backup.
  await file.write(payload.data);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: payload.mime,
    dialogTitle: 'Save your backup',
  });
}

/** The native picker rejects (rather than resolving) when the user backs out. */
function isPickerCancel(e: unknown): boolean {
  const err = e as { code?: unknown; message?: unknown } | null;
  return err?.code === 'ERR_PICKER_CANCELLED' || (typeof err?.message === 'string' && /cancel/i.test(err.message));
}

/**
 * Saves a backup into a folder the user picks on the phone (Android's folder picker, e.g.
 * Documents). The share sheet has no "save to files" target on most Android phones. Returns the
 * folder and file name, or null if the user backed out. A file with the same name isn't replaced:
 * Android adds " (1)".
 */
export async function saveBackupToFolder(db: Db, includePhotos = false): Promise<{ folder: string; file: string } | null> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (isPickerCancel(e)) return null;
    throw e;
  }
  const payload = await buildPayload(db, includePhotos);
  const file = dir.createFile(payload.name, payload.mime);
  await file.write(payload.data);
  return { folder: decodeURIComponent(dir.name), file: decodeURIComponent(file.name) };
}

export interface FileImportResult extends ImportResult {
  /** Photo files written from a zip backup. */
  photosRestored: number;
  /** Photo files that could not be written (their photos show a placeholder). */
  photosFailed: number;
}

/**
 * Writes the zip's photo files after the rows are in. Replace overwrites, Merge keeps a file that
 * is already there. One failed file never undoes the import: that photo shows the placeholder.
 */
async function writePhotoFiles(files: readonly BackupFile[], mode: ImportMode): Promise<{ restored: number; failed: number }> {
  let restored = 0;
  let failed = 0;
  for (const f of files) {
    try {
      new Directory(Paths.document, f.name.slice(0, f.name.indexOf('/'))).create({ idempotent: true, intermediates: true });
      const target = new File(Paths.document, f.name);
      if (target.exists) {
        if (mode === 'merge') continue;
        target.delete();
      }
      target.create();
      try {
        await target.write(f.bytes);
      } catch (e) {
        // A cut-off JPEG would show as a broken image; with no file the placeholder shows instead.
        if (target.exists) target.delete();
        throw e;
      }
      restored += 1;
    } catch (e) {
      logError('photo restore', e);
      failed += 1;
    }
  }
  return { restored, failed };
}

/** Lets the user pick a backup file (JSON or zip) and imports it. Returns null if they cancel. */
export async function pickAndImportBackup(
  db: Db,
  mode: ImportMode,
  opts: { restoreDeleted?: boolean } = {},
): Promise<FileImportResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'application/zip', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const picked = new File(result.assets[0].uri);
  let bytes: Uint8Array;
  try {
    bytes = await picked.bytes();
  } finally {
    // The picker copied the backup into the cache: it may hold body photos, so remove the copy.
    try {
      picked.delete();
    } catch {
      // Cleared with the cache anyway.
    }
  }
  let files: BackupFile[] = [];
  let backup: Backup;
  if (isZip(bytes)) {
    await yieldFrame();
    ({ backup, files } = readBackupZip(bytes));
  } else {
    backup = parseBackup(strFromU8(bytes));
  }
  // Rows first, in one transaction: a bad file changes nothing, and no photo is written for it.
  const imported = await importBackup(db, backup, mode, opts);
  // Only photos a row now points at: a row Merge skipped (deleted here, or an exercise that kept
  // its own photo) would leave its file an orphan. Names from the db are safe names only.
  const wanted = new Set(await photoNamesInDb(db));
  const written = await writePhotoFiles(
    files.filter((f) => wanted.has(f.name)),
    mode,
  );
  // Photos whose rows the import removed (Replace, or tombstones from the backup) go now, not at
  // the next launch. Best effort: the launch sweep tries again.
  await sweepPhotoFiles(db).catch(() => 0);
  return { ...imported, photosRestored: written.restored, photosFailed: written.failed };
}
