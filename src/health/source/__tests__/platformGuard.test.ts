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

const SRC_ROOT = path.join(__dirname, '..', '..', '..');
const IMPORT_RE = /['"]react-native-health-connect['"]|healthConnect\.android['"]|probe\.android['"]/;

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : walk(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

describe('Health Connect platform guard', () => {
  it('never imports react-native-health-connect outside *.android.ts(x) files', () => {
    const offenders = walk(SRC_ROOT)
      .filter((f) => !/\.android\.(ts|tsx)$/.test(f))
      .filter((f) => IMPORT_RE.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC_ROOT, f).split(path.sep).join('/'));
    expect(offenders).toEqual([]);
  });

  it('loads the iOS source module and probe stub without touching react-native-health-connect', () => {
    jest.isolateModules(() => {
      jest.doMock('react-native-health-connect', () => {
        throw new Error('react-native-health-connect must not load on iOS');
      });
      const ios = require('../index.ios') as typeof import('../index.ios');
      const fallback = require('../unavailable') as typeof import('../unavailable');
      const probeStub = require('../../probe.ts') as typeof import('../../probe');
      expect(ios.SUPPORTED_TYPES).not.toContain('BodyWaterMass');
      expect(ios.SUPPORTED_TYPES).not.toContain('BoneMass');
      expect(fallback.SUPPORTED_TYPES).toEqual(ios.SUPPORTED_TYPES);
      expect(probeStub.PROBE_TYPES).toEqual([]);
    });
  });
});
