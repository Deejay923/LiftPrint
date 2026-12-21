import { MOVEMENTS, seedExerciseId } from '@/data/exercises';
import { GRIP_AXES } from '@/lib/wayChooser';
import { gripPhrase, siblingGripIds } from '../siblingHint';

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

describe('sibling grips on absent values', () => {
  it('treats an absent grip as its own grip ("standard grip"), and finds named-grip siblings', () => {
    // Machine Row names no grip; the overhand one is its sibling and vice versa.
    expect(siblingGripIds(id('machine-row'))).toEqual(expect.arrayContaining([id('machine-row-overhand'), id('machine-row-neutral'), id('machine-row-underhand')]));
    expect(siblingGripIds(id('machine-row-overhand'))).toContain(id('machine-row'));
    expect(siblingGripIds(id('machine-row'))).not.toContain(id('seated-cable-row')); // other equipment
    expect(gripPhrase(id('machine-row'))).toBe('standard grip');
  });
  it('never reads a bare "standard" for a handle', () => {
    expect(gripPhrase(id('single-arm-pushdown'))).toBe('standard handle');
  });
});

describe('data the phrase relies on', () => {
  it('no movement has more than one grip/handle axis (gripPhrase reads the first)', () => {
    expect(MOVEMENTS.filter((m) => m.axes.filter((a) => GRIP_AXES.includes(a.id)).length > 1).map((m) => m.id)).toEqual([]);
  });
});
