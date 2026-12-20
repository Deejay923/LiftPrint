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

for (const d of devices) execFileSync('node', [join(root, 'scripts', 'push-test-backups.mjs'), d], { stdio: 'inherit' });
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
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(18)} ${String(secs).padStart(4)}s  ${device}`);
      if (!ok) console.log(out.split('\n').filter((l) => l.trim()).slice(-8).map((l) => `      ${l}`).join('\n'));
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
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed in ${Math.round((Date.now() - t0) / 60000)} min.`);
if (failed.length) console.log(`Failed: ${failed.map((r) => r.name).join(', ')}`);
process.exit(failed.length ? 1 : 0);
