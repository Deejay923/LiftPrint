import { cleanMessage, formatErrors, logError, MAX_ERRORS, recentErrors, resetErrorLog } from '../errorLog';

let mockStored = '';
let mockFail = false;
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    get exists() {
      return mockStored !== '';
    }
    textSync() {
      return mockStored;
    }
    writeSync(text: string) {
      if (mockFail) throw new Error('disk full');
      mockStored = text;
    }
  },
}));

const at = new Date('2026-12-16T13:05:00Z');

beforeEach(() => {
  mockStored = '';
  mockFail = false;
  resetErrorLog();
});

it('keeps errors across launches, counting repeats once', () => {
  logError('health sync', new Error('boom'), at);
  logError('health sync', new Error('boom'), at);
  resetErrorLog();
  expect(formatErrors()).toBe('2026-12-16 13:05Z health sync: Error: boom (×2)');
});

it('keeps only the last 50, newest first', () => {
  for (let i = 0; i < MAX_ERRORS + 5; i++) logError('x', `e${i}`, at);
  expect(recentErrors()).toHaveLength(MAX_ERRORS);
  expect(formatErrors().split('\n')[0]).toContain('e54');
});

it('drops what was searched for and keeps messages short', () => {
  expect(cleanMessage('GET https://x.org/search?q=my+dinner failed')).toBe('GET https://x.org/search failed');
  expect(cleanMessage('a\n'.repeat(500)).length).toBeLessThanOrEqual(200);
});

it('never throws, and reads a damaged file as empty', () => {
  mockStored = '{oops';
  expect(formatErrors()).toBe('');
  mockFail = true;
  expect(() => logError('x', 'y')).not.toThrow();
  expect(recentErrors()).toHaveLength(1);
});
