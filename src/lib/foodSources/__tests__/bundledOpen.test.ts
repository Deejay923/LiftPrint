/* Opening the bundled USDA database: a damaged or out-of-date copy is copied again, and a bundle that can't open falls back to live search. */
import { importDatabaseFromAssetAsync, openDatabaseAsync } from 'expo-sqlite';

import { BUNDLE_BUILT_AT } from '../bundleAsset';
import { BUNDLE_FILE, bundleIsCurrent, openBundle, resetBundle } from '../bundled';

jest.mock('expo-sqlite', () => ({
  defaultDatabaseDirectory: '/data/SQLite',
  deleteDatabaseAsync: jest.fn(async () => undefined),
  importDatabaseFromAssetAsync: jest.fn(async () => undefined),
  openDatabaseAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
  Directory: jest.fn(() => ({ list: () => [] })),
}));
jest.mock('../bundleAsset', () => ({ ...jest.requireActual('../bundleAsset'), bundleAssetId: () => 1 }));

/**
 * A fake opened database whose meta says `meta` rows, built at `stamp`, and whose foods table has `rows`;
 * `restaurant` is the same pair for the restaurant table (meta, actual).
 */
const fakeDb = (meta: number | null, rows: number | Error, stamp = BUNDLE_BUILT_AT, restaurant: [number | null, number] = [5, 5]) => ({
  closeAsync: jest.fn(async () => undefined),
  getAllAsync: jest.fn(async () => []),
  getFirstAsync: jest.fn(async (sql: string) => {
    if (sql.includes(`'built_at'`)) return { value: stamp };
    if (sql.includes(`'restaurant_row_count'`)) return restaurant[0] == null ? null : { value: String(restaurant[0]) };
    if (sql.includes('restaurant_foods')) return { n: restaurant[1] };
    if (sql.includes('meta')) return meta == null ? null : { value: String(meta) };
    if (rows instanceof Error) throw rows;
    return { n: rows };
  }),
});

const importMock = importDatabaseFromAssetAsync as jest.Mock;
const openMock = openDatabaseAsync as jest.Mock;

beforeEach(() => {
  resetBundle();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

it('the asset the code requires is in the repo', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { existsSync } = require('node:fs') as { existsSync: (p: string) => boolean };
  expect(existsSync(`${process.cwd()}/assets/${BUNDLE_FILE}`)).toBe(true);
});

describe('bundleIsCurrent', () => {
  it('is true only for this build, with the row count meta promises', async () => {
    expect(await bundleIsCurrent(fakeDb(10, 10))).toBe(true);
    expect(await bundleIsCurrent(fakeDb(10, 4))).toBe(false); // truncated copy
    expect(await bundleIsCurrent(fakeDb(null, 10))).toBe(false);
    expect(await bundleIsCurrent(fakeDb(10, new Error('database disk image is malformed')))).toBe(false);
    expect(await bundleIsCurrent(fakeDb(10, 10, '2026-01-01T00:00:00.000Z'))).toBe(false); // a rebuild behind
    expect(await bundleIsCurrent(fakeDb(10, 10, BUNDLE_BUILT_AT, [5, 2]))).toBe(false); // restaurant table truncated
    expect(await bundleIsCurrent(fakeDb(10, 10, BUNDLE_BUILT_AT, [null, 5]))).toBe(false); // a 6b-1 file
  });

  it('the generated stamp matches the committed asset', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(`${process.cwd()}/assets/${BUNDLE_FILE}`, { readOnly: true });
    const db = { getFirstAsync: async (sql: string) => raw.prepare(sql).get() } as unknown as Parameters<typeof bundleIsCurrent>[0];
    try {
      expect(await bundleIsCurrent(db)).toBe(true);
    } finally {
      raw.close();
    }
  });
});

describe('openBundle', () => {
  it('copies once and opens a whole bundle', async () => {
    const db = fakeDb(10, 10);
    openMock.mockResolvedValueOnce(db);
    expect(await openBundle()).toBe(db);
    expect(importMock).toHaveBeenCalledTimes(1);
    expect(importMock.mock.calls[0][1]).toMatchObject({ forceOverwrite: false });
  });

  it('copies again over a copy from an older build of the same release', async () => {
    const old = fakeDb(10, 10, '2026-01-01T00:00:00.000Z');
    const good = fakeDb(10, 10);
    openMock.mockResolvedValueOnce(old).mockResolvedValueOnce(good);
    expect(await openBundle()).toBe(good);
    expect(importMock.mock.calls[1][1]).toMatchObject({ forceOverwrite: true });
  });

  it('copies a damaged file again (an app killed mid-copy leaves one behind)', async () => {
    const bad = fakeDb(10, 3);
    const good = fakeDb(10, 10);
    openMock.mockResolvedValueOnce(bad).mockResolvedValueOnce(good);
    expect(await openBundle()).toBe(good);
    expect(bad.closeAsync).toHaveBeenCalled();
    expect(importMock.mock.calls[1][1]).toMatchObject({ forceOverwrite: true });
  });

  it('gives null, once, when the bundle stays damaged, so live search covers generic foods', async () => {
    openMock.mockResolvedValue(fakeDb(10, 3));
    expect(await openBundle()).toBeNull();
    expect(await openBundle()).toBeNull();
    expect(importMock).toHaveBeenCalledTimes(2); // remembered: not retried on every search
  });
});
