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
  writeFileSync(p: string, data: string): void;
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
