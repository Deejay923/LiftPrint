import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { toLocalDate } from '@/lib/dates';

import { exportBackup, importBackup, parseBackup, type ImportMode, type ImportResult } from './backup';
import type { Db } from './types';

const backupName = () => `fitness-backup-${toLocalDate()}.json`;

/** Writes a backup JSON to the cache dir and opens the share sheet (Drive, email…). */
export async function shareBackup(db: Db): Promise<void> {
  const backup = await exportBackup(db);
  const file = new File(Paths.cache, backupName());
  if (file.exists) file.delete();
  file.create();
  // write() is async in expo-file-system 58: without the await the share sheet could open before
  // the file was complete and hand over an empty or cut-off backup.
  await file.write(JSON.stringify(backup));
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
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
export async function saveBackupToFolder(db: Db): Promise<{ folder: string; file: string } | null> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (isPickerCancel(e)) return null;
    throw e;
  }
  const backup = await exportBackup(db);
  const file = dir.createFile(backupName(), 'application/json');
  await file.write(JSON.stringify(backup));
  return { folder: decodeURIComponent(dir.name), file: decodeURIComponent(file.name) };
}

/** Lets the user pick a backup file and imports it. Returns null if they cancel. */
export async function pickAndImportBackup(
  db: Db,
  mode: ImportMode,
  opts: { restoreDeleted?: boolean } = {},
): Promise<ImportResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const text = await new File(result.assets[0].uri).text();
  return importBackup(db, parseBackup(text), mode, opts);
}
