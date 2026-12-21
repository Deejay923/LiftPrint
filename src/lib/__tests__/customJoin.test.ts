/**
 * Spec for custom exercises that joined a movement (movement axes pass 3), in the style of
 * exerciseSearchSpec.test.ts. A joined custom is one more way of its movement everywhere: search
 * rows, scoped rows, the chooser, the sibling-grip hint and "Similar to". An unjoined custom is a
 * plain exercise row, as before.
 */
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { exerciseListRows, rankExercises, type ExerciseListRow, type SearchExercise } from '@/lib/exerciseSearch';
import { movementView, SEED_VIEW, type JoinRow } from '@/lib/movementView';
import { gripPhrase, siblingGripIds } from '@/lib/siblingHint';
import { similarExercises, type SimilarCandidate } from '@/lib/similar';
import { chipState, initialValues, pick } from '@/lib/wayChooser';

type Ex = SearchExercise & JoinRow;
const id = seedExerciseId;
const SEEDS: Ex[] = SEED_EXERCISES.map((s) => ({
  id: id(s.slug),
  name: s.name,
  primary_muscle: s.primary,
  is_custom: 0,
  archived: 0,
  movement_id: null,
  axis_values: null,
}));
const custom = (cid: string, name: string, movementId: string | null, values: Record<string, string> | null): Ex => ({
  id: cid,
  name,
  primary_muscle: 'upper_back',
  is_custom: 1,
  archived: 0,
  movement_id: movementId,
  axis_values: values ? JSON.stringify(values) : null,
});

const KNEELING = custom('c-kneel', 'Kneeling Cable Row', 'row', { equipment: 'Cable', style: 'Kneeling' });
const ALL: Ex[] = [...SEEDS, KNEELING];
const VIEW = movementView(ALL);

type Row = ExerciseListRow<Ex>;
const movementRow = (rows: Row[], name: string) => rows.find((r): r is Extract<Row, { kind: 'movement' }> => r.kind === 'movement' && r.name === name);

describe('a joined custom is a way of its movement in search', () => {
  it('"cable row": inside the scoped Row row with Cable preset, not a plain row', () => {
    const rows = exerciseListRows(ALL, 'cable row', new Map(), VIEW);
    const row = movementRow(rows, 'Row')!;
    expect(row.scoped).toBe(true);
    expect(row.preset).toEqual({ equipment: 'Cable' });
    expect(row.ways.map((w) => w.id).sort()).toEqual([id('seated-cable-row'), id('single-arm-cable-row'), id('wide-grip-seated-row'), 'c-kneel'].sort());
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === 'c-kneel')).toBe(false);
  });

  it('"kneeling cable row": the custom alone, one tap', () => {
    const rows = exerciseListRows(ALL, 'kneeling cable row', new Map(), VIEW);
    expect(rows[0]).toEqual({ kind: 'exercise', exercise: KNEELING });
  });

  it('"kneeling row" ranks it first by its typed value, and "row" counts it in the full movement row', () => {
    expect(rankExercises(ALL, 'kneeling row', VIEW)[0].id).toBe('c-kneel');
    const row = movementRow(exerciseListRows(ALL, 'row', new Map(), VIEW), 'Row')!;
    expect(row.scoped).toBe(false);
    expect(row.ways.map((w) => w.id)).toContain('c-kneel');
  });

  it('no query: the Row movement row holds it and it is never listed flat', () => {
    const rows = exerciseListRows(ALL, '', new Map(), VIEW);
    expect(movementRow(rows, 'Row')!.ways.map((w) => w.id)).toContain('c-kneel');
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === 'c-kneel')).toBe(false);
  });

  it('the quick-add + picks it when it was done last', () => {
    const lastDone = new Map([
      [id('seated-cable-row'), 1],
      ['c-kneel', 2],
    ]);
    expect(movementRow(exerciseListRows(ALL, 'row', lastDone, VIEW), 'Row')!.last!.id).toBe('c-kneel');
  });

  it('with the built-in view (no customs loaded) it is a plain row found by name', () => {
    const rows = exerciseListRows(ALL, 'kneeling', new Map(), SEED_VIEW);
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === 'c-kneel')).toBe(true);
    expect(movementRow(exerciseListRows(ALL, 'cable row', new Map(), SEED_VIEW), 'Row')!.ways.map((w) => w.id)).not.toContain('c-kneel');
  });

  it('an unjoined custom stays a plain row', () => {
    const plain = custom('c-plain', 'Banded Row', null, null);
    const all = [...SEEDS, plain];
    const view = movementView(all);
    const rows = exerciseListRows(all, 'row', new Map(), view);
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === 'c-plain')).toBe(true);
    expect(movementRow(rows, 'Row')!.ways.map((w) => w.id)).not.toContain('c-plain');
  });

  it('a join changes search for the same row objects as soon as the view changes (no stale cache)', () => {
    const plain = custom('c-x', 'Kneeling Band Row', null, null);
    const before = [...SEEDS, plain];
    expect(exerciseListRows(before, 'cable row', new Map(), movementView(before)).some((r) => r.kind === 'exercise' && r.exercise.id === 'c-x')).toBe(false);
    // Joined (a reload gives a new row object and a new view).
    const joined = { ...plain, movement_id: 'row', axis_values: JSON.stringify({ equipment: 'Cable', style: 'Kneeling' }) };
    const after = [...SEEDS, joined];
    const row = movementRow(exerciseListRows(after, 'cable row', new Map(), movementView(after)), 'Row')!;
    expect(row.ways.map((w) => w.id)).toContain('c-x');
  });
});

describe('the chooser with a joined custom', () => {
  const row = VIEW.movement('row')!;
  it('its typed value is a chip, and picking it lands on the custom', () => {
    const ways = row.options;
    const start = initialValues(row, ways, { equipment: 'Cable' });
    const style = chipState(row, ways, start).find((a) => a.axis.id === 'style')!;
    expect(style.chips.map((c) => c.label)).toContain('Kneeling');
    const picked = pick(row, ways, start, 'style', 'Kneeling');
    expect(picked).toMatchObject({ equipment: 'Cable', style: 'Kneeling' });
    expect(ways.find((w) => w.id === 'c-kneel')).toBeDefined();
  });

  it('initialValues starts on the custom when it was done last', () => {
    expect(initialValues(row, row.options, {}, new Map([['c-kneel', 5]]))).toMatchObject({ equipment: 'Cable', style: 'Kneeling' });
  });
});

describe('sibling-grip hint and Similar to', () => {
  it('a custom on another grip is a sibling of the seed, both ways', () => {
    const wide = custom('c-wide-pd', 'Wide Neutral Pulldown', 'vertical-pull', { equipment: 'Cable', arms: 'One arm', grip: 'Neutral' });
    const view = movementView([...SEEDS, wide]);
    expect(siblingGripIds('c-wide-pd', view)).toContain(id('single-arm-lat-pulldown'));
    expect(siblingGripIds(id('single-arm-lat-pulldown'), view)).toContain('c-wide-pd');
    expect(gripPhrase('c-wide-pd', view)).toBe('neutral grip');
    expect(siblingGripIds(id('single-arm-lat-pulldown'), SEED_VIEW)).not.toContain('c-wide-pd');
  });

  it('"Similar to" ranks a joined custom with the movement, even on another muscle', () => {
    const cand = (e: Ex, primary: string): SimilarCandidate & { id: string } => ({
      id: e.id,
      name: e.name,
      primary_muscle: primary,
      secondary_muscles: '[]',
      equipment: 'cable',
      is_compound: 1,
      compound_override: null,
      log_type: 'weight_reps',
    });
    const target = cand(SEEDS.find((s) => s.id === id('seated-cable-row'))!, 'upper_back');
    const odd = cand(KNEELING, 'biceps');
    const pool = [target, odd, cand(SEEDS.find((s) => s.id === id('barbell-curl'))!, 'biceps')];
    expect(similarExercises(target, pool, 6, VIEW).map((e) => e.id)).toEqual(['c-kneel']);
    expect(similarExercises(target, pool, 6, SEED_VIEW).map((e) => e.id)).toEqual([]);
  });
});
