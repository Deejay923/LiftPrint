import { MOVEMENTS, seedExerciseId } from '@/data/exercises';
import { buildMovements, canonicalValue, customWay, movementView, normaliseValues, sameWay, SEED_VIEW, type JoinRow } from '@/lib/movementView';
import { NONE } from '@/lib/wayChooser';

const row = (over: Partial<JoinRow> = {}): JoinRow => ({
  id: 'c1',
  name: 'Kneeling Cable Row',
  is_custom: 1,
  archived: 0,
  movement_id: 'row',
  axis_values: JSON.stringify({ equipment: 'Cable', style: 'Kneeling' }),
  ...over,
});
const rowMovement = (ms: ReturnType<typeof buildMovements>) => ms.find((m) => m.id === 'row')!;
const axis = (movementId: string, axisId: string) => MOVEMENTS.find((m) => m.id === movementId)!.axes.find((a) => a.id === axisId)!;

describe('customWay never throws and joins only what makes sense', () => {
  it('reads a joined custom', () => {
    expect(customWay(row())).toEqual({ movementId: 'row', values: { equipment: 'Cable', style: 'Kneeling' } });
  });

  it.each<[string, Partial<JoinRow>]>([
    ['a seed', { is_custom: 0 }],
    ['NULL movement', { movement_id: null }],
    ['NULL values', { axis_values: null }],
    ['an unknown movement id', { movement_id: 'no-such-movement' }],
    ['JSON that will not parse', { axis_values: '{"equipment":' }],
    ['a JSON array', { axis_values: '["Cable"]' }],
    ['JSON null', { axis_values: 'null' }],
    ['a JSON string', { axis_values: '"Cable"' }],
    ['a JSON number', { axis_values: '7' }],
  ])('null for %s', (_, over) => {
    expect(customWay(row(over))).toBeNull();
  });

  it('survives rows with the wrong types', () => {
    expect(customWay({ is_custom: 1, movement_id: 5 as unknown as string, axis_values: '{}' })).toBeNull();
    expect(customWay({ is_custom: 1, movement_id: 'row', axis_values: 5 as unknown as string })).toBeNull();
  });

  it('drops axes the movement does not have and values that are not text', () => {
    const w = customWay(row({ axis_values: JSON.stringify({ equipment: 'Cable', colour: 'Red', style: 7, arms: null }) }));
    expect(w).toEqual({ movementId: 'row', values: { equipment: 'Cable' } });
  });

  it('spells values like the movement does', () => {
    expect(customWay(row({ axis_values: JSON.stringify({ equipment: '  cable ', style: 'kneeling' }) }))!.values).toEqual({ equipment: 'Cable', style: 'kneeling' });
  });
});

describe('canonicalValue and normaliseValues', () => {
  it('reuses an existing spelling, trims and collapses spaces', () => {
    expect(canonicalValue(axis('row', 'equipment'), '  cable ')).toBe('Cable');
    expect(canonicalValue(axis('row', 'style'), '  half   kneeling ')).toBe('half kneeling');
    expect(canonicalValue(axis('row', 'style'), '   ')).toBe(NONE);
  });

  it('"Standard" on an axis with no base is the absent chip, not a new value', () => {
    expect(canonicalValue(axis('row', 'grip'), 'standard')).toBe(NONE);
    // Bench press grip has a real Standard value (its base).
    expect(canonicalValue(axis('bench-press', 'grip'), 'standard')).toBe('Standard');
  });

  it('keeps only the movement axes and leaves absent ones out', () => {
    const row = MOVEMENTS.find((m) => m.id === 'row')!;
    expect(normaliseValues(row, { equipment: 'cable', grip: '', arms: 'Both arms', foo: 'x' })).toEqual({ equipment: 'Cable', arms: 'Both arms' });
  });
});

describe('sameWay compares like the chooser', () => {
  const row = MOVEMENTS.find((m) => m.id === 'row')!;
  const incline = MOVEMENTS.find((m) => m.id === 'incline-press')!;

  it('finds the seed with the same values, case ignored', () => {
    expect(sameWay(row, { equipment: 'cable', style: 'seated', arms: 'both arms', grip: 'close' })?.id).toBe(seedExerciseId('seated-cable-row'));
  });

  it('an absent axis is its base: no angle on Incline press is the incline one', () => {
    expect(sameWay(incline, { equipment: 'Dumbbell' })?.id).toBe(seedExerciseId('incline-dumbbell-press'));
    expect(sameWay(incline, { equipment: 'Dumbbell', angle: 'Incline' })?.id).toBe(seedExerciseId('incline-dumbbell-press'));
  });

  it('an absent axis without a base matches only ways that leave it out too', () => {
    // Machine Row (Seated) leaves grip out; Machine Row (Overhand) names it.
    expect(sameWay(row, { equipment: 'Machine', style: 'Seated', arms: 'Both arms' })?.id).toBe(seedExerciseId('machine-row'));
    expect(sameWay(row, { equipment: 'Machine', style: 'Seated', arms: 'Both arms', grip: 'Wide' })).toBeNull();
  });

  it('leaves out excludeId', () => {
    const seated = seedExerciseId('seated-cable-row');
    expect(sameWay(row, { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Close' }, seated)).toBeNull();
  });
});

describe('buildMovements', () => {
  it('is MOVEMENTS itself with no joined customs', () => {
    expect(buildMovements([])).toBe(MOVEMENTS);
    expect(buildMovements([row({ movement_id: null })])).toBe(MOVEMENTS);
    expect(movementView([])).toBe(SEED_VIEW);
  });

  it('adds a joined custom as a way with its id, values and label, and its typed value to the axis', () => {
    const ms = buildMovements([row()]);
    const m = rowMovement(ms);
    const way = m.options.find((o) => o.id === 'c1')!;
    expect(way).toEqual({ slug: null, id: 'c1', values: { equipment: 'Cable', style: 'Kneeling' }, label: 'Cable · Kneeling' });
    expect(m.axes.find((a) => a.id === 'style')!.values).toContain('Kneeling');
    // Never mutates the built-ins.
    expect(MOVEMENTS.find((x) => x.id === 'row')!.axes.find((a) => a.id === 'style')!.values).not.toContain('Kneeling');
    expect(MOVEMENTS.find((x) => x.id === 'row')!.options.some((o) => o.id === 'c1')).toBe(false);
    // Other movements are the same objects.
    expect(ms.find((x) => x.id === 'squat')).toBe(MOVEMENTS.find((x) => x.id === 'squat'));
  });

  it('skips archived customs and ones the same as an existing way', () => {
    const dupOfSeed = row({ id: 'c2', name: 'My Seated Row', axis_values: JSON.stringify({ equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Close' }) });
    const ms = buildMovements([row({ archived: 1 }), dupOfSeed]);
    expect(ms).toBe(MOVEMENTS);
  });

  it('two customs typing the same value in different case share one spelling (the first by name)', () => {
    const a = row({ id: 'a', name: 'A Row', axis_values: JSON.stringify({ equipment: 'Cable', style: 'Kneeling' }) });
    const b = row({ id: 'b', name: 'B Row', axis_values: JSON.stringify({ equipment: 'Dumbbell', style: 'kneeling' }) });
    const m = rowMovement(buildMovements([b, a]));
    expect(m.axes.find((x) => x.id === 'style')!.values.filter((v) => v.toLowerCase() === 'kneeling')).toEqual(['Kneeling']);
    expect(m.options.find((o) => o.id === 'b')!.values.style).toBe('Kneeling');
  });

  it('a second custom with the same combination as the first is not joined', () => {
    const a = row({ id: 'a', name: 'A Row' });
    const b = row({ id: 'b', name: 'B Row' });
    const m = rowMovement(buildMovements([a, b]));
    expect(m.options.filter((o) => o.slug === null).map((o) => o.id)).toEqual(['a']);
  });

  it('a custom leaving every axis out reads Standard', () => {
    const m = buildMovements([row({ movement_id: 'squat', axis_values: '{}' })]).find((x) => x.id === 'squat')!;
    expect(m.options.find((o) => o.id === 'c1')!.label).toBe('Standard');
  });
});

describe('movementView', () => {
  it('looks up customs and built-ins, and lists variants both ways', () => {
    const rows = [row()];
    const view = movementView(rows);
    expect(movementView(rows)).toBe(view);
    expect(view.wayOf('c1')!.movement.name).toBe('Row');
    expect(view.variantIds(seedExerciseId('seated-cable-row'))).toContain('c1');
    expect(view.variantIds('c1')).toContain(seedExerciseId('seated-cable-row'));
    expect(view.movement('row')!.options.length).toBe(MOVEMENTS.find((m) => m.id === 'row')!.options.length + 1);
    expect(SEED_VIEW.wayOf('c1')).toBeNull();
  });
});

describe('customWay length cap', () => {
  it('trims before capping, so leading spaces never cost characters', () => {
    const v = 'x'.repeat(30);
    expect(customWay(row({ axis_values: JSON.stringify({ equipment: 'Cable', style: `   ${v}` }) }))!.values.style).toBe(v);
  });
});
