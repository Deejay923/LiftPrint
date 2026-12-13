import { alignPrevious } from '../previous';

const s = (type: 'warmup' | 'working' | 'drop', w = 0) => ({ type, w });

describe('alignPrevious', () => {
  it('skips last time’s warm-up when lining up working sets', () => {
    const prev = [s('warmup', 40), s('working', 100), s('working', 100), s('working', 100)];
    const got = alignPrevious([s('working'), s('working'), s('working')], prev);
    expect(got.map((p) => p?.w)).toEqual([100, 100, 100]);
  });

  it('lines up warm-ups with warm-ups', () => {
    const prev = [s('warmup', 40), s('warmup', 60), s('working', 100)];
    const got = alignPrevious([s('warmup'), s('working'), s('warmup')], prev);
    expect(got.map((p) => p?.w)).toEqual([40, 100, 60]);
  });

  it('repeats the last set of a kind when this session has more', () => {
    const prev = [s('working', 100), s('working', 105)];
    expect(alignPrevious([s('working'), s('working'), s('working')], prev).map((p) => p?.w)).toEqual([100, 105, 105]);
  });

  it('gives nothing for a kind last time didn’t have', () => {
    expect(alignPrevious([s('warmup')], [s('working', 100)])).toEqual([undefined]);
    expect(alignPrevious([s('working')], [])).toEqual([undefined]);
  });

  it('treats drop sets as work', () => {
    const prev = [s('working', 100), s('drop', 70)];
    expect(alignPrevious([s('working'), s('drop')], prev).map((p) => p?.w)).toEqual([100, 70]);
  });
});
