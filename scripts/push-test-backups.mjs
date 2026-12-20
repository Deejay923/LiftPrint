/**
 * Copies the backup fixtures that flows pick in the system file picker (.maestro/fixtures/) into
 * the emulator's Download folder: DEMO for history-demo.yaml (the real Replace import) and PHOTOS
 * for photos.yaml (Merge). Other flows load state with the test-only deep link
 * (subflows/load-state.yaml), so SEED isn't pushed.
 *
 * Usage: node scripts/push-test-backups.mjs [serial]   (default: $ANDROID_SERIAL or emulator-5554)
 *
 * Emulators only, on purpose: the flows import them with Replace, which wipes the phone's data.
 * Regenerate the fixtures with: UPDATE_FIXTURES=1 npx jest src/test
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const FILES = ['liftprint-DEMO-backup.json', 'liftprint-PHOTOS-backup.zip'];
const dir = join(import.meta.dirname, '..', '.maestro', 'fixtures');
const serial = process.argv[2] ?? process.env.ANDROID_SERIAL ?? 'emulator-5554';

if (!serial.startsWith('emulator-')) {
  console.error(`Refusing to push test backups to ${serial}: emulators only (they're imported with Replace, which wipes data).`);
  process.exit(1);
}
const missing = FILES.filter((f) => !existsSync(join(dir, f)));
if (missing.length > 0) {
  console.error(`Missing ${missing.join(', ')}. Run: UPDATE_FIXTURES=1 npx jest src/test`);
  process.exit(1);
}

const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
for (const f of FILES) adb('push', join(dir, f), `/sdcard/Download/${f}`);
// Index them so the system file picker lists them under Downloads.
adb('shell', 'content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary');
console.log(`Pushed ${FILES.join(', ')} to ${serial}:/sdcard/Download/`);
