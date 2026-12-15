import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { toLocalDate } from '@/lib/dates';

import { exportBackup, importBackup, parseBackup, type ImportMode, type ImportResult } from './backup';
import type { Db } from './types';

/** Writes a backup JSON to the cache dir and opens the share sheet (Drive, email, Files…). */
export async function shareBackup(db: Db): Promise<void> {
  const backup = await exportBackup(db);
  const file = new File(Paths.cache, `fitness-backup-${toLocalDate()}.json`);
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
