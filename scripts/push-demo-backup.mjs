/**
 * Copies the demo backup (.maestro/fixtures/liftprint-DEMO-backup.json) into the emulator's
 * Download folder, where the Maestro flow history-demo.yaml picks it in the system file picker.
 *
 * Usage: node scripts/push-demo-backup.mjs [serial]   (default: $ANDROID_SERIAL or emulator-5554)
 *
 * Emulators only, on purpose: that flow imports it with Replace, which wipes the phone's data.
 * Regenerate the fixture with: UPDATE_DEMO_FIXTURE=1 npx jest src/test/__tests__/demoData.test.ts
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const FILE = 'liftprint-DEMO-backup.json';
const local = join(import.meta.dirname, '..', '.maestro', 'fixtures', FILE);
const serial = process.argv[2] ?? process.env.ANDROID_SERIAL ?? 'emulator-5554';

if (!serial.startsWith('emulator-')) {
  console.error(`Refusing to push the demo backup to ${serial}: emulators only (it's imported with Replace, which wipes data).`);
  process.exit(1);
}
if (!existsSync(local)) {
  console.error(`Missing ${local}. Run: UPDATE_DEMO_FIXTURE=1 npx jest src/test/__tests__/demoData.test.ts`);
  process.exit(1);
}

const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const remote = `/sdcard/Download/${FILE}`;
adb('push', local, remote);
// Index it so the system file picker lists it under Downloads.
adb('shell', 'content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary');
console.log(`Pushed ${FILE} to ${serial}:${remote}`);
