import { addDays } from '../dates';
import { daysApart, defaultPair, isProgressPhotoName, progressPhotoId, progressPhotoName, type PhotoLite } from '../progressPhotos';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: { document: 'doc', cache: 'cache' } }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));


const p = (id: string, date: string, pose: string | null = null): PhotoLite => ({ id, date, pose });
const ids = (pair: ReturnType<typeof defaultPair>) => pair?.map((x) => x.id);

describe('names', () => {
  it('maps a row id to a file name and back', () => {
    expect(progressPhotoName('abc-123_X')).toBe('progress-photos/abc-123_X.jpg');
    expect(progressPhotoId('progress-photos/abc-123_X.jpg')).toBe('abc-123_X');
  });

  it('rejects anything that is not exactly progress-photos/<safe id>.jpg', () => {
    for (const bad of ['../progress-photos/a.jpg', 'progress-photos/../a.jpg', 'progress-photos/a.png', 'progress-photos/a/b.jpg', '/progress-photos/a.jpg', 'exercise-photos/a.jpg', 'progress-photos/.jpg', 'progress-photos/a b.jpg']) {
      expect(isProgressPhotoName(bad)).toBe(false);
      expect(progressPhotoId(bad)).toBeNull();
    }
  });
});

describe('defaultPair', () => {
  it('needs 2 photos', () => {
    expect(defaultPair([])).toBeNull();
    expect(defaultPair([p('a', '2026-01-01')])).toBeNull();
  });

  it('pairs the oldest and newest of the same pose, ignoring other poses in between', () => {
    const photos = [p('f1', '2026-01-01', 'front'), p('s1', '2026-01-05', 'side'), p('f2', '2026-03-01', 'front'), p('s2', '2026-02-01', 'side')];
    expect(ids(defaultPair(photos))).toEqual(['f1', 'f2']);
  });

  it('prefers the pose photographed most recently', () => {
    const photos = [p('f1', '2026-01-01', 'front'), p('f2', '2026-02-01', 'front'), p('b1', '2026-01-10', 'back'), p('b2', '2026-04-01', 'back')];
    expect(ids(defaultPair(photos))).toEqual(['b1', 'b2']);
  });

  it('falls back to the oldest and newest of any pose when no pose has two', () => {
    const photos = [p('f1', '2026-01-01', 'front'), p('s1', '2026-02-01', 'side'), p('n1', '2026-03-01')];
    expect(ids(defaultPair(photos))).toEqual(['f1', 'n1']);
  });

  it('takes photos without a pose as one group only when nothing has a pose twice', () => {
    expect(ids(defaultPair([p('b', '2026-02-01'), p('a', '2026-01-01')]))).toEqual(['a', 'b']);
  });

  it('is independent of the input order', () => {
    const photos = [p('f2', '2026-03-01', 'front'), p('f1', '2026-01-01', 'front')];
    expect(ids(defaultPair(photos))).toEqual(['f1', 'f2']);
  });
});

describe('daysApart', () => {
  it('words the gap', () => {
    expect(daysApart('2026-12-01', '2026-12-01')).toBe('Same day');
    expect(daysApart('2026-12-01', addDays('2026-12-01', 1))).toBe('1 day apart');
    expect(daysApart('2026-12-31', '2026-12-01')).toBe('30 days apart');
  });
});
