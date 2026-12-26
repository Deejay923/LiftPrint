import * as androidSource from '../index.android';
import * as iosSource from '../index.ios';
// Import unavailable directly: under defaultPlatform: 'android', '../index' resolves to index.android.
import * as defaultSource from '../unavailable';
import type { HealthSource } from '../types';

jest.mock('react-native-health-connect', () => ({}));

const SOURCES: readonly HealthSource[] = [defaultSource, iosSource, androidSource];

it('keeps the fallback, iOS and Android source modules aligned with HealthSource', () => {
  expect(SOURCES).toHaveLength(3);
  for (const s of SOURCES) {
    expect(s.SUPPORTED_TYPES.length).toBeGreaterThan(0);
  }
});
