/* eslint-disable @typescript-eslint/no-require-imports */
type Dirent = { name: string; isDirectory: () => boolean };
const fs = require('node:fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => Dirent[];
  readFileSync: (p: string, e: 'utf8') => string;
};
const path = require('node:path') as {
  join: (...p: string[]) => string;
  relative: (a: string, b: string) => string;
  sep: string;
};
declare const __dirname: string;

// Text/TextInput from react-native fall back to Roboto. Everything goes through T / Field so the
// app font (Rubik) applies; the files below set fontFamily themselves.
const ALLOWED = [
  'components/ui.tsx',
  'components/SetRow.tsx',
  'components/TimeField.tsx',
  'components/PlanEditor.tsx',
  'components/SetLabelChip.tsx',
];

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : walk(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

test('Text and TextInput are only imported from react-native by allow-listed files', () => {
  const root = path.join(__dirname, '..');
  const offenders = walk(root)
    .filter((f) => !ALLOWED.includes(path.relative(root, f).split(path.sep).join('/')))
    .filter((f) => {
      const src = fs.readFileSync(f, 'utf8');
      const imports = [...src.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s+from\s+'react-native'/g)];
      return imports.some((m) => m[1].split(',').some((n) => /^(Text|TextInput)$/.test(n.trim().split(/\s+as\s+/)[0])));
    })
    .map((f) => path.relative(root, f));
  expect(offenders).toEqual([]);
});
