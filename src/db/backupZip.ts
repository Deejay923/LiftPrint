/**
 * Backups as a zip (stage 7c, plan G10): `backup.json` plus the photo files, so body photos can
 * come along when the user asks for it. Pure: no file system and no database, so it is easy to test.
 * zipSync / unzipSync block the JS thread (about 60 ms per MB), so the caller shows a busy state first.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

import { EXERCISE_PHOTO_RE } from '@/lib/photos';
import { PROGRESS_NAME_RE } from '@/lib/progressPhotos';

import { BackupError, parseBackup, type Backup } from './backup';

export const BACKUP_JSON = 'backup.json';
/** More than this unzipped is refused (a zip bomb, or the wrong file). */
export const MAX_UNZIPPED_BYTES = 300 * 1024 * 1024;
/** Past this the export warns and offers to leave the photos out. */
export const WARN_PHOTO_BYTES = 100 * 1024 * 1024;

export interface BackupFile {
  /** `progress-photos/<id>.jpg` or `exercise-photos/<name>.jpg` */
  name: string;
  bytes: Uint8Array;
}

/** A photo name this app made, and so one a backup may carry. Anything else is never read or written. */
export function isBackupPhotoName(name: string): boolean {
  return PROGRESS_NAME_RE.test(name) || EXERCISE_PHOTO_RE.test(name);
}

/** The photo names a backup's rows point at (safe names only, each once). */
export function referencedPhotoNames(backup: Pick<Backup, 'tables'>): string[] {
  const names = new Set<string>();
  for (const r of backup.tables.progress_photos ?? []) {
    if (typeof r.file === 'string' && isBackupPhotoName(r.file)) names.add(r.file);
  }
  for (const r of backup.tables.exercises ?? []) {
    if (typeof r.photo_uri === 'string' && isBackupPhotoName(r.photo_uri)) names.add(r.photo_uri);
  }
  return [...names];
}

/** The zip's bytes: backup.json deflated, the photos stored as they are (a JPEG doesn't shrink). */
export function buildBackupZip(backup: Backup, files: readonly BackupFile[]): Uint8Array {
  const entries: Zippable = { [BACKUP_JSON]: [strToU8(JSON.stringify(backup)), { level: 6 }] };
  for (const f of files) {
    if (!isBackupPhotoName(f.name)) continue;
    entries[f.name] = [f.bytes, { level: 0 }];
  }
  return zipSync(entries);
}

/** Zip files start with "PK"; a JSON backup starts with "{" (or whitespace). */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

/**
 * Reads a backup zip. Only `backup.json` and photo files with names this app makes are taken:
 * anything else (including `..` and absolute names) is left unread. Refuses a zip that would
 * unzip past MAX_UNZIPPED_BYTES, before unpacking it.
 */
export function readBackupZip(bytes: Uint8Array, maxBytes = MAX_UNZIPPED_BYTES): { backup: Backup; files: BackupFile[] } {
  let total = 0;
  let tooBig = false;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => {
        if (f.name !== BACKUP_JSON && !isBackupPhotoName(f.name)) return false;
        total += f.originalSize;
        if (total > maxBytes) {
          tooBig = true;
          return false;
        }
        return true;
      },
    });
  } catch {
    throw new BackupError("That file isn't a readable zip backup.");
  }
  if (tooBig) throw new BackupError('That backup is too big to open (over 300 MB unzipped).');
  const json = entries[BACKUP_JSON];
  if (!json) throw new BackupError("That zip has no backup.json, so it isn't a backup from this app.");
  const backup = parseBackup(strFromU8(json));
  const files = Object.entries(entries)
    .filter(([name]) => name !== BACKUP_JSON)
    .map(([name, data]) => ({ name, bytes: data }));
  return { backup, files };
}
