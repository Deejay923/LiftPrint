/**
 * Runs every Maestro flow on all connected emulators from one shared queue: when an emulator
 * finishes a flow it takes the next one, so none sits idle while another has a backlog (what
 * `maestro test --shard-split` does, since it deals flows out by count, not by how long they take).
 * A failing flow never stops the run. Biggest files go first, so the long flows start early.
 *
 * Usage: node scripts/e2e-queue.mjs [flow names...]     e.g. node scripts/e2e-queue.mjs today progress
 * Output: one PASS/FAIL line per flow, then a summary. Full logs: <temp>/liftprint-e2e/<flow>.log
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

// Green PASS / red FAIL in a terminal; plain text when piped to a file.
const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (tty ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = paint(32);
const red = paint(31);
const dim = paint(2);
const flowDir = join(root, '.maestro');
const logDir = join(tmpdir(), 'liftprint-e2e');
mkdirSync(logDir, { recursive: true });

const devices = execFileSync('adb', ['devices'], { encoding: 'utf8' })
  .split('\n')
  .map((l) => l.trim().split(/\s+/))
  .filter(([id, state]) => id?.startsWith('emulator-') && state === 'device')
  .map(([id]) => id);
if (devices.length === 0) {
  console.error('No emulator is online (adb devices).');
  process.exit(2);
}

const wanted = process.argv.slice(2).map((n) => n.replace(/\.yaml$/, ''));
const flows = readdirSync(flowDir)
  .filter((f) => f.endsWith('.yaml') && f !== 'config.yaml')
  .filter((f) => wanted.length === 0 || wanted.includes(f.replace(/\.yaml$/, '')))
  .sort((a, b) => statSync(join(flowDir, b)).size - statSync(join(flowDir, a)).size);

const APP_ID = 'com.dj923.fitnessapp';
const RELEASE_APK = 'android/app/build/outputs/apk/release/app-release.apk';

function disableAirplaneMode(device) {
  try {
    execFileSync('adb', ['-s', device, 'shell', 'cmd', 'connectivity', 'airplane-mode', 'disable'], { stdio: 'ignore' });
  } catch {
    // Best effort: some emulator images ignore or don't support this command.
  }
}

function installedApkInfo(device) {
  let pathOut = '';
  try {
    pathOut = execFileSync('adb', ['-s', device, 'shell', 'pm', 'path', APP_ID], { encoding: 'utf8' });
  } catch {
    pathOut = '';
  }
  const apkPath = pathOut
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('package:') && l.endsWith('base.apk'))
    ?.slice('package:'.length);
  if (!apkPath) {
    console.error(`${red(APP_ID)} is not installed on ${device}. Install it with:\n  adb -s ${device} install -r ${RELEASE_APK}`);
    process.exit(2);
  }
  let sha = '';
  try {
    sha = execFileSync('adb', ['-s', device, 'shell', 'sha256sum', apkPath], { encoding: 'utf8' }).trim().split(/\s+/)[0] ?? '';
  } catch {
    console.error(`${red(`Failed to read APK hash on ${device}.`)} Check that the emulator is still online (adb devices).`);
    process.exit(2);
  }
  let updated = 'unknown';
  try {
    const dump = execFileSync('adb', ['-s', device, 'shell', 'dumpsys', 'package', APP_ID], { encoding: 'utf8' });
    const match = dump.match(/lastUpdateTime=([^\r\n]+)/);
    if (match) updated = match[1].trim();
  } catch {
    // Optional metadata for the mismatch message.
  }
  return { device, sha, updated };
}

// Every device must have the app (a missing install fails every flow at launch), and all of them
// the same build: a stale APK on one emulator fails its share of flows for no reason.
const infos = devices.map(installedApkInfo);
if (new Set(infos.map((i) => i.sha)).size > 1) {
  console.error(red('Connected emulators have different APKs installed:'));
  for (const i of infos) console.error(`  ${i.device}: sha256=${i.sha.slice(0, 12)}  lastUpdateTime=${i.updated}`);
  console.error(`\nInstall the same build on every emulator before running e2e:queue:\n  ${devices.map((d) => `adb -s ${d} install -r ${RELEASE_APK}`).join('\n  ')}`);
  process.exit(2);
}

for (const d of devices) {
  disableAirplaneMode(d);
  execFileSync('node', [join(root, 'scripts', 'push-test-backups.mjs'), d], { stdio: 'inherit' });
}
console.log(`Running ${flows.length} flows on ${devices.join(', ')}. Logs: ${logDir}\n`);

const results = [];
const queue = [...flows];

function run(device, flow) {
  return new Promise((resolve) => {
    const started = Date.now();
    let out = '';
    const p = spawn('maestro', ['test', '--udid', device, '--no-ansi', join(flowDir, flow)], { shell: true, env: { ...process.env, MAESTRO_DISABLE_UPDATE_CHECK: 'true' } });
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const secs = Math.round((Date.now() - started) / 1000);
      const name = flow.replace(/\.yaml$/, '');
      writeFileSync(join(logDir, `${name}.log`), out);
      const ok = code === 0;
      if (!ok) disableAirplaneMode(device);
      console.log(`${ok ? green('PASS') : red('FAIL')}  ${name.padEnd(18)} ${String(secs).padStart(4)}s  ${device}`);
      if (!ok) console.log(dim(out.split('\n').filter((l) => l.trim()).slice(-8).map((l) => `      ${l}`).join('\n')));
      results.push({ name, ok, secs, device });
      resolve();
    });
  });
}

async function worker(device) {
  for (let flow = queue.shift(); flow; flow = queue.shift()) await run(device, flow);
}

const t0 = Date.now();
await Promise.all(devices.map(worker));

const failed = results.filter((r) => !r.ok);
console.log(`\n${green(`${results.length - failed.length} passed`)}, ${(failed.length ? red : green)(`${failed.length} failed`)} in ${Math.round((Date.now() - t0) / 60000)} min.`);
if (failed.length) console.log(red(`Failed: ${failed.map((r) => r.name).join(', ')}`));
process.exit(failed.length ? 1 : 0);
