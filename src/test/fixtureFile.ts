/**
 * Maestro backup fixtures in .maestro/fixtures/. A test builds the backup from code and compares it
 * byte for byte with the committed file. Regenerate after a schema, seed or builder change with:
 *   UPDATE_FIXTURES=1 npx jest src/test
 * (UPDATE_DEMO_FIXTURE=1 still works.) scripts/push-test-backups.mjs copies them to the emulators.
 */
import type { Backup } from '@/db/backup';

// Node built-ins via require, like src/test/nodeDb.ts (the app's tsconfig has no Node types).
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs') as {
  existsSync(p: string): boolean;
  mkdirSync(p: string, o: { recursive: boolean }): void;
  readFileSync(p: string, enc: 'utf8'): string;
  readFileSync(p: string): Uint8Array;
  writeFileSync(p: string, data: string | Uint8Array): void;
};
const path = require('node:path') as { join(...p: string[]): string; dirname(p: string): string };
/* eslint-enable @typescript-eslint/no-require-imports */

const UPDATE = process.env.UPDATE_FIXTURES === '1' || process.env.UPDATE_DEMO_FIXTURE === '1';

/** Writes the fixture when asked to (or when it's missing), then checks the committed file matches. */
export function expectMatchesFixture(fileName: string, backup: Backup): void {
  // Jest runs from the project root.
  const file = path.join(process.cwd(), '.maestro', 'fixtures', fileName);
  const text = JSON.stringify(backup, null, 1) + '\n';
  if (UPDATE || !fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  expect(fs.readFileSync(file, 'utf8')).toBe(text);
}

/**
 * The same for a binary fixture (a backup zip). A zip carries file times that depend on the machine,
 * so the committed file is compared by what it holds (`describe` turns the bytes into something
 * comparable), not byte for byte.
 */
export function expectMatchesBinaryFixture(fileName: string, bytes: Uint8Array, describe: (bytes: Uint8Array) => unknown): void {
  const file = path.join(process.cwd(), '.maestro', 'fixtures', fileName);
  if (UPDATE || !fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
  expect(describe(fs.readFileSync(file))).toEqual(describe(bytes));
}
