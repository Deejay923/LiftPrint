/**
 * SPEC for the exercise search (plan movement-axes.md, pass 0, written by Opus).
 *
 * These expectations are the spec: pass 1 makes them pass WITHOUT editing them. If one looks
 * wrong, stop and ask; don't change the expectation to match the code.
 *
 * Matching
 * - An exercise's search text: its name, its movement's name, its axis values (except "Both
 *   arms" / "Both legs", which add nothing), its aliases, and its primary muscle (the muscle as
 *   whole words only, as matchesExercise does today, so "ab" doesn't pull in Abductors by label).
 * - Normalise both sides: lower case, punctuation and hyphens to spaces ("Pull-Up" → "pull up").
 * - Synonyms, both ways: one = single = 1 = unilateral; db = dumbbell; bb = barbell;
 *   ez = e-z; fly = flye = flyes = flies; pulldown = pull-down = pull down;
 *   pushdown = push-down = push down = pressdown; rdl = romanian deadlift; ohp = overhead press.
 * - Plurals: a trailing s / es is dropped on both sides ("raises", "curls", "delts").
 * - Every query word must be the START of some word in the search text (word prefix, so "pend"
 *   finds Pendulum while typing, but "arm" doesn't find "Farmer's"). Muscle words: whole words.
 *
 * Ranking (rankExercises; a movement row takes the place of its best way), first rule first:
 * 1. Exact: the whole query (words in any order) equals the name, the bare name without trailing
 *    `(...)`, an alias or the movement name (normalised).
 * 2. More query words matching a whole word (not prefix-only or alias-only).
 * 3. More query words equal to a whole movement-name word ("pull": Vertical pull beats Pullover).
 * 4. More query words matched by the movement's name ("incline db": Incline press beats the
 *    incline fly, curl and Y-raise, which match "incline" only as an axis value or name word).
 * 5. The movement's name fully covered by the query ("cable row": Row beats Upright row).
 * 6. More of the exercise's axis values named by the query (most specific first; filler words
 *    like "machine", "bar", "loaded", "arm", "leg" need not be typed).
 * 7. Fewer query words matching only an axis value (not name, movement, muscle or alias).
 * 8. Matched without needing an alias beats alias-only ("1 arm lateral": the lateral raises
 *    beat every "iso lateral" brand alias).
 * 9. Name, case-insensitive (localeCompare; rows tie-break on their shown name).
 *
 * With no query, rows are sorted by the name they show (movement name or exercise name),
 * lower-cased, with localeCompare.
 *
 * Rows (exerciseListRows)
 * - One matching way of a movement: that exercise alone, one tap, no movement row.
 * - Several: one movement row with those ways. scoped = some of the movement's ways in `all`
 *   didn't match. preset = the axis values the query named that every way in the row shares.
 * - A custom exercise (no movement) is always an exercise row, found by name and muscle.
 */
import { MOVEMENTS, SEED_EXERCISES, seedExerciseId, type Muscle } from '@/data/exercises';
import { exerciseListRows, rankExercises, type ExerciseListRow, type SearchExercise } from '@/lib/exerciseSearch';

const id = seedExerciseId;
const ALL: SearchExercise[] = SEED_EXERCISES.map((s) => ({ id: id(s.slug), name: s.name, primary_muscle: s.primary }));
type Row = ExerciseListRow<SearchExercise>;

function waysOf(movement: string): string[] {
  const m = MOVEMENTS.find((x) => x.name === movement);
  if (!m) throw new Error(`no movement ${movement}`);
  return m.options.map((o) => id(o.slug)).sort();
}

function expectExercise(row: Row | undefined, slug: string) {
  expect(row).toBeDefined();
  expect(row!.kind).toBe('exercise');
  if (row!.kind === 'exercise') expect(row!.exercise.id).toBe(id(slug));
}

function expectMovement(row: Row | undefined, name: string, want: { scoped: boolean; ways: string[]; preset: Record<string, string> }) {
  expect(row).toBeDefined();
  expect(row!.kind).toBe('movement');
  if (row!.kind !== 'movement') return;
  expect(row!.name).toBe(name);
  expect(row!.scoped).toBe(want.scoped);
  expect(row!.ways.map((w) => w.id).sort()).toEqual(want.ways.slice().sort());
  expect(row!.preset).toEqual(want.preset);
}

/** No exercise row may repeat a way that a movement row in the same list already holds. */
function expectNoWayListedTwice(rows: Row[]) {
  const inMovement = new Set(rows.flatMap((r) => (r.kind === 'movement' ? r.ways.map((w) => w.id) : [])));
  for (const r of rows) if (r.kind === 'exercise') expect(inMovement.has(r.exercise.id)).toBe(false);
}

const rowsFor = (q: string, lastDone?: ReadonlyMap<string, number>) => exerciseListRows(ALL, q, lastDone);
const ids = (q: string) => rankExercises(ALL, q).map((e) => e.id);

describe('search spec: the queries from plan section 3', () => {
  it('"single arm delt fly" → Rear Delt Fly (Cable) alone, one tap', () => {
    const rows = rowsFor('single arm delt fly');
    expectExercise(rows[0], 'cable-rear-delt-fly');
    expect(rows.some((r) => r.kind === 'movement')).toBe(false);
  });

  it('"1 arm lateral" → Lateral raise scoped to the one-arm ways, ahead of the "iso lateral" aliases', () => {
    const rows = rowsFor('1 arm lateral');
    expectMovement(rows[0], 'Lateral raise', {
      scoped: true,
      ways: ['single-arm-lateral-raise', 'cable-lateral-raise', 'lean-away-cable-lateral-raise'].map(id),
      preset: { arms: 'One arm' },
    });
    // The one-arm plate-loaded pulldowns only match "lateral" through "iso lateral" aliases.
    expect(ids('1 arm lateral')).toContain(id('single-arm-front-pulldown-plate-loaded'));
  });

  it('"rope pulldown" → Triceps Pushdown (Rope) first (exact alias), then the rope straight-arm pulldown', () => {
    const rows = rowsFor('rope pulldown');
    expectExercise(rows[0], 'rope-pushdown');
    expectExercise(rows[1], 'rope-straight-arm-pulldown');
  });

  it('"wide cable row" → Wide-Grip Seated Row (Cable) alone', () => {
    const rows = rowsFor('wide cable row');
    expectExercise(rows[0], 'wide-grip-seated-row');
    expect(rows.some((r) => r.kind === 'movement' && r.name === 'Row')).toBe(false);
  });

  it('"db rdl" → Romanian deadlift scoped to the two dumbbell ways, Dumbbell preset', () => {
    expectMovement(rowsFor('db rdl')[0], 'Romanian deadlift', {
      scoped: true,
      ways: ['dumbbell-romanian-deadlift', 'single-leg-rdl'].map(id),
      // "rdl" names the Romanian style too (both ways have it; the stiff-legged one doesn't).
      preset: { equipment: 'Dumbbell', style: 'Romanian' },
    });
  });

  it('"one leg press" → Single-Leg Press (Machine) alone', () => {
    expectExercise(rowsFor('one leg press')[0], 'single-leg-press');
  });

  it('"row" → the full Row movement first, none of its ways listed flat', () => {
    const rows = rowsFor('row');
    expectMovement(rows[0], 'Row', { scoped: false, ways: waysOf('Row'), preset: {} });
    expectNoWayListedTwice(rows);
    // Other movements with "row" in the name still show (Upright row as its own movement row).
    expect(rows.some((r) => r.kind === 'movement' && r.name === 'Upright row')).toBe(true);
  });

  it('"rear delt" → the full Rear delt movement first', () => {
    const rows = rowsFor('rear delt');
    expectMovement(rows[0], 'Rear delt', { scoped: false, ways: waysOf('Rear delt'), preset: {} });
    // The Y-raises are rear-delt work by muscle, so they show too, after it.
    expect(rows.some((r) => r.kind === 'movement' && r.name === 'Y-raise')).toBe(true);
  });

  it('"incline db" → Incline Press (Dumbbell) alone, ahead of the incline fly, curl and Y-raise', () => {
    const rows = rowsFor('incline db');
    expectExercise(rows[0], 'incline-dumbbell-press');
    const order = ids('incline db');
    for (const other of ['incline-dumbbell-fly', 'incline-dumbbell-curl', 'incline-dumbbell-y-raise']) {
      expect(order).toContain(id(other));
      expect(order.indexOf(id('incline-dumbbell-press'))).toBeLessThan(order.indexOf(id(other)));
    }
  });

  it('"cable row" → Row scoped to the 3 cable rows (wide grip included), Cable preset, ahead of Upright Row (Cable)', () => {
    const rows = rowsFor('cable row');
    expectMovement(rows[0], 'Row', {
      scoped: true,
      ways: ['seated-cable-row', 'single-arm-cable-row', 'wide-grip-seated-row'].map(id),
      preset: { equipment: 'Cable' },
    });
    const upright = rows.findIndex((r) => r.kind === 'exercise' && r.exercise.id === id('cable-upright-row'));
    expect(upright).toBeGreaterThan(0);
    expectNoWayListedTwice(rows);
  });
});

describe('search spec: the 1.1-1.6 seeds', () => {
  it('"pendulum" → Pendulum Squat first (exact alias), the other pendulum lifts after', () => {
    const rows = rowsFor('pendulum');
    expectExercise(rows[0], 'pendulum-squat');
    const order = ids('pendulum');
    for (const other of ['pendulum-reverse-lunge', 'pendulum-hip-press']) expect(order).toContain(id(other));
  });

  it('"pend" (still typing) is ambiguous: Pendlay Row and Pendulum Squat both lead (name order), "pendu" settles it', () => {
    // Both name a style/machine axis value starting "pend" and tie on every rule but the name.
    // No tie-break heuristic: one more letter decides.
    const top2 = rowsFor('pend')
      .slice(0, 2)
      .map((r) => (r.kind === 'exercise' ? r.exercise.id : r.name));
    expect(top2).toEqual([id('pendlay-row'), id('pendulum-squat')]);
    expectExercise(rowsFor('pendu')[0], 'pendulum-squat');
  });

  it('"plate loaded row" and "plate-loaded row" → Row scoped to the 8 plate-loaded rows', () => {
    const want = {
      scoped: true,
      ways: [
        'plate-loaded-chest-supported-row',
        'high-row-plate-loaded',
        'low-row-plate-loaded',
        'lever-row-plate-loaded',
        'vertical-row-plate-loaded',
        't-bar-row-plate-loaded',
        'one-arm-row-plate-loaded',
        'one-arm-underhand-row-plate-loaded',
      ].map(id),
      preset: { equipment: 'Plate-loaded' },
    };
    expectMovement(rowsFor('plate loaded row')[0], 'Row', want);
    expectMovement(rowsFor('plate-loaded row')[0], 'Row', want);
  });

  it('"hammer curl" → Biceps curl scoped to the two hammer ways, Hammer preset; the hammer preacher curl after', () => {
    const rows = rowsFor('hammer curl');
    expectMovement(rows[0], 'Biceps curl', {
      scoped: true,
      ways: ['hammer-curl', 'rope-hammer-curl'].map(id),
      preset: { grip: 'Hammer' },
    });
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === id('hammer-preacher-curl'))).toBe(true);
  });

  it('"hip abduction" → the full Hip abduction movement first', () => {
    expectMovement(rowsFor('hip abduction')[0], 'Hip abduction', { scoped: false, ways: waysOf('Hip abduction'), preset: {} });
  });

  it('"bb row" → Row scoped to the barbell rows, Barbell preset', () => {
    expectMovement(rowsFor('bb row')[0], 'Row', {
      scoped: true,
      ways: ['barbell-row', 'pendlay-row', 'seal-row'].map(id),
      preset: { equipment: 'Barbell' },
    });
  });

  it('"ohp" → the full Overhead press movement first', () => {
    expectMovement(rowsFor('ohp')[0], 'Overhead press', { scoped: false, ways: waysOf('Overhead press'), preset: {} });
  });
});

describe('search spec: synonyms, plurals and word starts', () => {
  const same: string[][] = [
    ['lat pulldown', 'lat pull-down', 'lat pull down'],
    ['tricep pushdown', 'tricep push-down', 'tricep push down', 'tricep pressdown', 'tricep pulldown', 'tricep pull down', 'triceps pulldown'],
    ['cable fly', 'cable flye', 'cable flyes', 'cable flies'],
    ['db curl', 'dumbbell curl'],
    ['bb squat', 'barbell squat'],
    ['ez curl', 'e-z curl'],
    ['one arm row', 'single arm row', '1 arm row', 'one-arm row', 'unilateral row'],
    ['rdl', 'romanian deadlift'],
    ['ohp', 'overhead press'],
    ['lateral raise', 'lateral raises', 'Lateral Raises'],
    ['leg curl', 'leg curls'],
  ];
  it.each(same)('"%s" finds the same exercises as its other spellings', (first, ...others) => {
    const want = [...ids(first)].sort();
    expect(want.length).toBeGreaterThan(0);
    for (const q of others) expect([...ids(q)].sort()).toEqual(want);
  });

  it('a few spellings find the lift they name', () => {
    expect(ids('lat pull-down')).toContain(id('lat-pulldown'));
    expect(ids('tricep pressdown')).toContain(id('tricep-pushdown'));
    expectExercise(rowsFor('single arm tricep pulldown')[0], 'single-arm-pushdown');
    expectMovement(rowsFor('tricep pull down')[0], 'Triceps pushdown', { scoped: false, ways: waysOf('Triceps pushdown'), preset: {} });
    expect(ids('lat pulldown')).toContain(id('lat-pulldown'));
    expect(ids('lat pulldown')).not.toContain(id('tricep-pushdown'));
    expect(ids('cable flyes')).toContain(id('cable-fly'));
    expect(ids('e-z curl')).toContain(id('ez-bar-curl'));
    expect(ids('1 arm row')).toContain(id('dumbbell-row'));
    expect(ids('1 arm row')).toContain(id('single-arm-cable-row'));
    expect(ids('rear delts')).toContain(id('face-pull'));
  });

  it('matches word starts, not the middle of a word', () => {
    expect(ids('arm')).not.toContain(id('farmers-carry'));
    expect(ids('arm')).toContain(id('suitcase-carry')); // One arm
    expect(ids('hyper')).toContain(id('back-extension')); // alias "hyperextension"
  });

  it('keeps matching while a split spelling is half typed ("lat pull dow" on the way to "lat pull down")', () => {
    for (const q of ['lat pull d', 'lat pull dow', 'lat pull down']) expect(ids(q)).toContain(id('lat-pulldown'));
    for (const q of ['tricep push d', 'tricep push dow']) expect(ids(q)).toContain(id('tricep-pushdown'));
  });

  it('sees a renamed exercise at once (nothing cached by id)', () => {
    const before = { id: 'custom-x', name: 'Zercher Squat', primary_muscle: 'quads' as Muscle };
    expect(rankExercises([before], 'zercher')).toHaveLength(1);
    const after = { ...before, name: 'Anderson Squat' };
    expect(rankExercises([after], 'zercher')).toHaveLength(0);
    expect(rankExercises([after], 'anderson')).toHaveLength(1);
  });

  it('"Both arms" / "Both legs" add nothing to the search text', () => {
    expect(ids('both')).toEqual([]);
  });

  it('an empty or blank query matches nothing', () => {
    expect(ids('')).toEqual([]);
    expect(ids('   ')).toEqual([]);
  });
});

describe('list rows with no query', () => {
  const rows = rowsFor('');

  it('lists every movement with 2+ ways as one full row, and nothing twice', () => {
    for (const m of MOVEMENTS.filter((x) => x.options.length > 1)) {
      const row = rows.find((r) => r.kind === 'movement' && r.name === m.name);
      expectMovement(row, m.name, { scoped: false, ways: waysOf(m.name), preset: {} });
    }
    expectNoWayListedTwice(rows);
  });

  it('keeps a one-way movement and a standalone exercise as plain rows', () => {
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === id('front-squat'))).toBe(true);
    expect(rows.some((r) => r.kind === 'exercise' && r.exercise.id === id('plank'))).toBe(true);
  });

  it('covers every exercise exactly once', () => {
    const listed = rows.flatMap((r) => (r.kind === 'movement' ? r.ways.map((w) => w.id) : [r.exercise.id]));
    expect(listed.sort()).toEqual(ALL.map((e) => e.id).sort());
  });

  it('sorts rows by the name they show (movement name or exercise name)', () => {
    const shown = rows.map((r) => (r.kind === 'movement' ? r.name : r.exercise.name).toLowerCase());
    expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
  });

  it('works on a filtered list: a movement down to one way is a plain exercise', () => {
    const subset = ALL.filter((e) => e.id === id('barbell-row') || e.id === id('plank'));
    const r = exerciseListRows(subset, '');
    expect(r.map((x) => x.kind)).toEqual(['exercise', 'exercise']);
  });

  it('a full row is full relative to the list it was given (muscle-group chip)', () => {
    const backOnly = ALL.filter((e) => waysOf('Row').includes(e.id) && e.id !== id('inverted-row'));
    const r = exerciseListRows(backOnly, '');
    expect(r).toHaveLength(1);
    expectMovement(r[0], 'Row', { scoped: false, ways: waysOf('Row').filter((w) => w !== id('inverted-row')), preset: {} });
  });
});

describe('quick add: the last-used way of a movement row', () => {
  it('is the most recently done way in the row', () => {
    const last = new Map([
      [id('barbell-row'), 200],
      [id('wide-grip-seated-row'), 100],
    ]);
    const row = rowsFor('row', last)[0];
    expect(row.kind === 'movement' && row.last?.id).toBe(id('barbell-row'));
  });

  it('only looks at the ways the query left in a scoped row', () => {
    const last = new Map([
      [id('barbell-row'), 200],
      [id('wide-grip-seated-row'), 100],
    ]);
    const row = rowsFor('cable row', last)[0];
    expect(row.kind === 'movement' && row.last?.id).toBe(id('wide-grip-seated-row'));
  });

  it('is null when none of its ways was ever done', () => {
    const row = rowsFor('row', new Map([[id('plank'), 500]]))[0];
    expect(row.kind === 'movement' && row.last).toBeNull();
  });

  it('works with no query too', () => {
    const rows = rowsFor('', new Map([[id('lat-pulldown'), 50]]));
    const vp = rows.find((r) => r.kind === 'movement' && r.name === 'Vertical pull');
    expect(vp?.kind === 'movement' && vp.last?.id).toBe(id('lat-pulldown'));
  });
});

describe('custom exercises (no movement yet: pass 3 adds that)', () => {
  const custom = { id: 'custom-kneeling-row', name: 'Kneeling Cable Row', primary_muscle: 'lats' as Muscle };
  const withCustom = [...ALL, custom];

  it('is found by name and listed as a plain exercise, after the movement the query names', () => {
    const rows = exerciseListRows(withCustom, 'cable row');
    expect(rows[0].kind === 'movement' && rows[0].name).toBe('Row');
    const at = rows.findIndex((r) => r.kind === 'exercise' && r.exercise.id === custom.id);
    expect(at).toBeGreaterThan(0);
  });

  it('is found by its muscle', () => {
    expect(rankExercises(withCustom, 'lats').map((e) => e.id)).toContain(custom.id);
  });

  it('is a plain row with no query', () => {
    expect(exerciseListRows(withCustom, '').some((r) => r.kind === 'exercise' && r.exercise.id === custom.id)).toBe(true);
  });
});

describe('search spec: review fixes', () => {
  it('zero-result fixes: irregular plurals, stemmed phrases/synonyms, mid-typing and joined words', () => {
    expect(ids('push ups')).toContain(id('push-up'));
    expect(ids('pushups')).toContain(id('push-up'));
    expect(ids('pullups')).toContain(id('pull-up'));
    expect([...ids('calves')].sort()).toEqual([...ids('calf')].sort());
    expect([...ids('rdls')].sort()).toEqual([...ids('rdl')].sort());
    expect(ids('sing')).toContain(id('single-arm-cable-row'));
    expect(ids('benchpress')).toContain(id('barbell-bench-press'));
    expect(ids('tbar')).toContain(id('t-bar-row'));
    expect(ids('latpulldown')).toContain(id('lat-pulldown'));
  });

  it('gym shorthand, brand aliases and muscle aliases', () => {
    expectExercise(rowsFor('back squat')[0], 'back-squat');
    expectExercise(rowsFor('military press')[0], 'overhead-press');
    expect([...ids('oh press')].sort()).toEqual([...ids('overhead press')].sort());
    expect([...ids('dl')].sort()).toEqual([...ids('deadlift')].sort());
    expect(rowsFor('bss')[0]).toMatchObject({ kind: 'movement', name: 'Split squat' });
    expect(ids('cgbp')).toContain(id('close-grip-bench-press'));
    expect([...ids('sa row')].sort()).toEqual([...ids('one arm row')].sort());
    expect(ids('sa')).toContain(id('sandbag-carry'));
    expect([...ids('dumbell curl')].sort()).toEqual([...ids('dumbbell curl')].sort());
    expect(ids('rower')).toContain(id('rowing-machine'));
    expect([...ids('arsenal row')].sort()).toEqual([...ids('plate loaded row')].sort());
    expect([...ids('hammer strength row')].sort()).toEqual([...ids('plate loaded row')].sort());
    expect(ids('delt')).toContain(id('lateral-raise'));
    expect(ids('delt')).toContain(id('face-pull'));
    expect(rowsFor('side delt')[0]).toMatchObject({ kind: 'movement', name: 'Lateral raise' });
    expect(ids('front delt')).toContain(id('front-raise'));
    expect(ids('pec')).toContain(id('barbell-bench-press'));
    expect(ids('back')).toContain(id('lat-pulldown'));
    expect(ids('back')).toContain(id('barbell-shrug'));
    expect(ids('kb')).toContain(id('kettlebell-farmers-carry'));
  });

  it('ranking: whole words beat prefixes, 1-letter non-final guard, exact bare names, and shown-name tie-breaks', () => {
    const pullRows = rowsFor('pull');
    const vp = pullRows.findIndex((r) => r.kind === 'movement' && r.name === 'Vertical pull');
    const po = pullRows.findIndex((r) => r.kind === 'movement' && r.name === 'Pullover');
    expect(vp).toBeGreaterThanOrEqual(0);
    expect(po).toBeGreaterThan(vp);

    const abRows = rowsFor('ab');
    const hipAbd = abRows.findIndex((r) => r.kind === 'movement' && r.name === 'Hip abduction');
    const abWheel = abRows.findIndex((r) => r.kind === 'exercise' && r.exercise.id === id('ab-wheel'));
    expect(abWheel).toBeGreaterThanOrEqual(0);
    expect(hipAbd === -1 || abWheel < hipAbd).toBe(true);

    const latRows = rowsFor('lat');
    const latVp = latRows.findIndex((r) => r.kind === 'movement' && r.name === 'Vertical pull');
    const latRaise = latRows.findIndex((r) => r.kind === 'movement' && r.name === 'Lateral raise');
    expect(latVp).toBeGreaterThanOrEqual(0);
    expect(latRaise).toBeGreaterThan(latVp);

    expect(ids('t bar')).not.toContain(id('trap-bar-deadlift'));
    expect(ids('t bar')).toContain(id('t-bar-row'));
    expect(ids('v squat')).not.toContain(id('vertical-leg-press'));
    expect(ids('v squat')).toContain(id('v-squat'));

    expectExercise(rowsFor('dumbbell bench press')[0], 'dumbbell-bench-press');
    expectExercise(rowsFor('hack squat')[0], 'hack-squat');

    const chestOrder = ids('chest');
    expect(chestOrder.indexOf(id('barbell-bench-press'))).toBeLessThan(chestOrder.indexOf(id('chest-supported-row')));

    // Preset ignores alias-only ways: Vertical Row (Plate-Loaded) matches "seated row" via alias only,
    // so Row still keeps its Seated preset.
    const seatedRows = rowsFor('seated row');
    expect(seatedRows[0]).toMatchObject({ kind: 'movement', name: 'Row', scoped: true, preset: { style: 'Seated' } });
    if (seatedRows[0]?.kind === 'movement') {
      expect(seatedRows[0].ways.map((w) => w.id)).toContain(id('vertical-row-plate-loaded'));
      expect(seatedRows[0].total).toBe(waysOf('Row').length);
    }
    expectNoWayListedTwice(seatedRows);

    // Maestro guard: "lat pulldown" stays a movement row.
    expect(rowsFor('lat pulldown')[0]).toMatchObject({ kind: 'movement', name: 'Vertical pull' });
  });

  it('presets: multi-word axis values name on core words', () => {
    const singleRow = rowsFor('single row')[0];
    expect(singleRow).toMatchObject({ kind: 'movement', name: 'Row', scoped: true, preset: { arms: 'One arm' } });
    const plateRow = rowsFor('plate row')[0];
    const plateLoaded = rowsFor('plate loaded row')[0];
    expect(plateRow?.kind).toBe('movement');
    expect(plateLoaded?.kind).toBe('movement');
    if (plateRow?.kind === 'movement' && plateLoaded?.kind === 'movement') {
      expect(plateRow.ways.map((w) => w.id).sort()).toEqual(plateLoaded.ways.map((w) => w.id).sort());
      expect(plateRow.preset).toEqual(plateLoaded.preset);
    }
  });
});
