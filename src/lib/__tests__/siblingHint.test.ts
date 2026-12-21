import { seedExerciseId, siblingGripIds } from '@/data/exercises';
import { gripPhrase } from '../siblingHint';

const id = seedExerciseId;

describe('siblingGripIds', () => {
  it('finds the same movement on another grip, nothing else', () => {
    const sibs = siblingGripIds(id('lat-pulldown'));
    expect(sibs).toEqual(expect.arrayContaining([id('close-grip-lat-pulldown'), id('neutral-grip-lat-pulldown'), id('reverse-grip-lat-pulldown')]));
    expect(sibs).not.toContain(id('single-arm-lat-pulldown')); // different arms
    expect(sibs).not.toContain(id('machine-lat-pulldown')); // different equipment
    expect(sibs).not.toContain(id('lat-pulldown'));
  });
  it('is empty without a grip axis or outside a movement', () => {
    expect(siblingGripIds(id('front-squat'))).toEqual([]);
    expect(siblingGripIds('custom-1')).toEqual([]);
  });
  it('covers the handle axis (bar and rope pushdown)', () => {
    expect(siblingGripIds(id('rope-pushdown'))).toContain(id('tricep-pushdown'));
  });
});

describe('gripPhrase', () => {
  it('reads "wide grip" for grips and the bare value for handles', () => {
    expect(gripPhrase(id('lat-pulldown'))).toBe('wide grip');
    expect(gripPhrase(id('rope-pushdown'))).toBe('rope');
  });
});
