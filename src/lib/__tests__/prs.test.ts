import {
  badgeText,
  bestsFor,
  candidates,
  describeHit,
  e1rm,
  formatRecordValue,
  prsByWorkout,
  prsInWorkout,
  recordKey,
  type PrExercise,
  type PrHit,
  type PrSet,
} from '../prs';

const LOADED: PrExercise = { log_type: 'weight_reps', load_type: 'total' };
const PER_HAND: PrExercise = { log_type: 'weight_reps', load_type: 'per_hand' };
const PULLUP: PrExercise = { log_type: 'weight_reps', load_type: 'bodyweight_plus' };
const PUSHUP: PrExercise = { log_type: 'bodyweight_reps', load_type: 'bodyweight_plus' };
const ASSISTED: PrExercise = { log_type: 'weight_reps', load_type: 'assisted' };
const PLANK: PrExercise = { log_type: 'duration', load_type: 'total' };
const RUN: PrExercise = { log_type: 'distance_duration', load_type: 'total' };

let seq = 0;
function set(p: Partial<PrSet> & { w?: string }): PrSet {
  const { w = 'w1', ...rest } = p;
  seq += 1;
  return {
    id: `s${seq}`,
    workout_id: w,
    started_at: `2026-01-0${w.replace(/\D/g, '') || 1}T10:00:00Z`,
    type: 'working',
    completed: 1,
    weight_kg: null,
    right_weight_kg: null,
    reps: null,
    reps_left: null,
    reps_right: null,
    bodyweight_kg: null,
    input_unit: 'kg',
    duration_s: null,
    distance_m: null,
    ...rest,
  };
}

const kinds = (hits: Map<string, PrHit[]>, setId: string) => (hits.get(setId) ?? []).map((h) => `${h.record.kind}${h.record.n ?? ''}${h.record.side ?? ''}`);

describe('e1rm', () => {
  it('uses Epley, treats a single as its own 1RM, and stops at 12 reps', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 5)).toBeCloseTo(116.667, 2);
    expect(e1rm(100, 12)).toBeCloseTo(140, 5);
    expect(e1rm(100, 13)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });
});

describe('candidates', () => {
  it('ignores warm-ups and unfinished sets', () => {
    expect(candidates(LOADED, set({ type: 'warmup', weight_kg: 60, reps: 5 }))).toEqual([]);
    expect(candidates(LOADED, set({ completed: 0, weight_kg: 60, reps: 5 }))).toEqual([]);
  });

  it('counts drop and rest-pause sets', () => {
    expect(candidates(LOADED, set({ type: 'drop', weight_kg: 60, reps: 5 })).length).toBeGreaterThan(0);
    expect(candidates(LOADED, set({ type: 'rest_pause', weight_kg: 60, reps: 3 })).length).toBeGreaterThan(0);
  });

  it('gives a loaded set heaviest, e1RM, volume and rep PRs up to its reps', () => {
    const c = candidates(LOADED, set({ weight_kg: 100, reps: 5 }));
    expect(c.map(recordKey).sort()).toEqual(['e1rm||', 'heaviest||', 'rep|1|', 'rep|3|', 'rep|5|', 'volume||'].sort());
    expect(c.find((x) => x.kind === 'volume')!.value).toBe(500);
  });

  it('has no e1RM above 12 reps', () => {
    const c = candidates(LOADED, set({ weight_kg: 40, reps: 15 }));
    expect(c.some((x) => x.kind === 'e1rm')).toBe(false);
    expect(c.filter((x) => x.kind === 'rep').map((x) => x.n)).toEqual([1, 3, 5, 8, 10, 12]);
  });

  it('counts both dumbbells in per-hand volume but not in the load', () => {
    const c = candidates(PER_HAND, set({ weight_kg: 30, reps: 10 }));
    expect(c.find((x) => x.kind === 'heaviest')!.value).toBe(30);
    expect(c.find((x) => x.kind === 'volume')!.value).toBe(600);
  });

  it('skips sets with no weight or no reps on loaded lifts', () => {
    expect(candidates(LOADED, set({ weight_kg: null, reps: 5 }))).toEqual([]);
    expect(candidates(LOADED, set({ weight_kg: 100, reps: 0 }))).toEqual([]);
  });

  it('keeps per-side records apart, right side falling back to the left weight', () => {
    const c = candidates(LOADED, set({ weight_kg: 20, reps_left: 10, reps_right: 8 }));
    const heaviest = c.filter((x) => x.kind === 'heaviest');
    expect(heaviest.map((x) => [x.side, x.value])).toEqual([
      ['L', 20],
      ['R', 20],
    ]);
    expect(c.filter((x) => x.kind === 'rep' && x.side === 'R').map((x) => x.n)).toEqual([1, 3, 5, 8]);
  });

  it('judges bodyweight moves on reps and added weight, never on body weight', () => {
    const c = candidates(PULLUP, set({ weight_kg: 10, reps: 6, bodyweight_kg: 80 }));
    expect(c.find((x) => x.kind === 'reps')!.value).toBe(6);
    expect(c.find((x) => x.kind === 'added')!.value).toBe(10);
    expect(c.some((x) => x.kind === 'heaviest' || x.kind === 'e1rm' || x.kind === 'volume')).toBe(false);
    // No body weight snapshot: the same records.
    expect(candidates(PULLUP, set({ weight_kg: 10, reps: 6 })).map(recordKey)).toEqual(c.map(recordKey));
  });

  it('gives a bodyweight-only set reps and 0-added rep records, no "added" record', () => {
    const c = candidates(PUSHUP, set({ reps: 20 }));
    expect(c.some((x) => x.kind === 'added')).toBe(false);
    expect(c.filter((x) => x.kind === 'rep').every((x) => x.value === 0 && x.addedOnly)).toBe(true);
  });

  it('records the least assistance at each rep count for assisted moves', () => {
    const c = candidates(ASSISTED, set({ weight_kg: 25, reps: 8, bodyweight_kg: 80 }));
    expect(c.map(recordKey)).toEqual(['assist|1|', 'assist|3|', 'assist|5|', 'assist|8|']);
    expect(c.every((x) => x.value === 25)).toBe(true);
  });

  it('records duration, distance and pace', () => {
    expect(candidates(PLANK, set({ duration_s: 90 })).map((x) => [x.kind, x.value])).toEqual([['duration', 90]]);
    const run = candidates(RUN, set({ distance_m: 5000, duration_s: 1500 }));
    expect(run.map((x) => [x.kind, x.value])).toEqual([
      ['distance', 5000],
      ['pace', 300],
    ]);
    expect(candidates(RUN, set({ distance_m: 0, duration_s: 600 }))).toEqual([]);
  });
});

describe('bestsFor', () => {
  it('keeps the first set to reach a value on a tie', () => {
    const a = set({ weight_kg: 100, reps: 5, w: 'w1' });
    const b = set({ weight_kg: 100, reps: 5, w: 'w2' });
    expect(bestsFor(LOADED, [a, b]).get('heaviest||')!.set.id).toBe(a.id);
  });

  it('compares mixed kg and lb in kg', () => {
    const kg = set({ weight_kg: 100, reps: 3, input_unit: 'kg' });
    const lb = set({ weight_kg: 225 * 0.45359237, reps: 3, input_unit: 'lb' });
    const best = bestsFor(LOADED, [kg, lb]).get('heaviest||')!;
    expect(best.set.id).toBe(lb.id); // 225 lb = 102.06 kg
    expect(formatRecordValue(best, 'lb')).toBe('225 lb');
  });

  it('treats the same load typed in both units as a tie', () => {
    const kg = set({ weight_kg: 100, reps: 3 });
    const lb = set({ weight_kg: 100.0004, reps: 3, input_unit: 'lb' });
    expect(bestsFor(LOADED, [kg, lb]).get('heaviest||')!.set.id).toBe(kg.id);
  });

  it('lower is better for assistance and pace', () => {
    const more = set({ weight_kg: 30, reps: 8 });
    const less = set({ weight_kg: 20, reps: 8 });
    expect(bestsFor(ASSISTED, [more, less]).get('assist|8|')!.value).toBe(20);
    const slow = set({ distance_m: 5000, duration_s: 1600 });
    const fast = set({ distance_m: 5000, duration_s: 1500 });
    expect(bestsFor(RUN, [slow, fast]).get('pace||')!.set.id).toBe(fast.id);
  });
});

describe('prsInWorkout', () => {
  const prior = () => bestsFor(LOADED, [set({ weight_kg: 95, reps: 5, w: 'w1' })]);

  it('gives no badges without an earlier value (first session is the baseline)', () => {
    const today = [set({ weight_kg: 100, reps: 5, w: 'w2' })];
    expect(prsInWorkout(LOADED, today, new Map()).size).toBe(0);
  });

  it('badges a heavier set with heaviest, e1RM, volume and its top rep count only', () => {
    const s = set({ weight_kg: 100, reps: 5, w: 'w2' });
    const hits = prsInWorkout(LOADED, [s], prior());
    expect(kinds(hits, s.id)).toEqual(['e1rm', 'heaviest', 'rep5', 'volume']);
  });

  it('does not count a tie', () => {
    const s = set({ weight_kg: 95, reps: 5, w: 'w2' });
    expect(prsInWorkout(LOADED, [s], prior()).size).toBe(0);
  });

  it('gives each record to the best set of the workout only', () => {
    const a = set({ weight_kg: 100, reps: 5, w: 'w2' });
    const b = set({ weight_kg: 102.5, reps: 5, w: 'w2' });
    const hits = prsInWorkout(LOADED, [a, b], prior());
    expect(hits.has(a.id)).toBe(false);
    expect(kinds(hits, b.id)).toContain('heaviest');
  });

  it('does not badge a record nothing earlier qualified for (first 12-rep set)', () => {
    const s = set({ weight_kg: 50, reps: 12, w: 'w2' });
    const hits = prsInWorkout(LOADED, [s], prior());
    // 50 × 12 = 600 beats the 475 volume; the 12-rep record is new, so no badge for it.
    expect(kinds(hits, s.id)).toEqual(['volume']);
  });

  it('ignores warm-ups even when they are heavier', () => {
    const s = set({ type: 'warmup', weight_kg: 120, reps: 1, w: 'w2' });
    expect(prsInWorkout(LOADED, [s], prior()).size).toBe(0);
  });

  it('badges a heavier e1RM from a set that is not the heaviest', () => {
    const p = bestsFor(LOADED, [set({ weight_kg: 100, reps: 3, w: 'w1' })]); // e1RM 110
    const s = set({ weight_kg: 90, reps: 10, w: 'w2' }); // e1RM 120
    // The 5-, 8- and 10-rep records are new (nothing earlier went past 3 reps): no badge for those.
    expect(kinds(prsInWorkout(LOADED, [s], p), s.id)).toEqual(['e1rm', 'volume']);
  });

  it('judges each side separately', () => {
    const p = bestsFor(LOADED, [set({ weight_kg: 20, reps_left: 10, reps_right: 10, w: 'w1' })]);
    const s = set({ weight_kg: 20, reps_left: 10, reps_right: 12, w: 'w2' });
    const hits = kinds(prsInWorkout(LOADED, [s], p), s.id);
    expect(hits).toEqual(['e1rmR', 'volumeR']);
  });

  it('badges more reps and more added weight on bodyweight moves, ignoring body weight', () => {
    const p = bestsFor(PULLUP, [set({ reps: 8, bodyweight_kg: 80, w: 'w1' })]);
    const heavierBody = set({ reps: 8, bodyweight_kg: 85, w: 'w2' });
    expect(prsInWorkout(PULLUP, [heavierBody], p).size).toBe(0);
    const moreReps = set({ reps: 10, bodyweight_kg: 80, w: 'w2' });
    expect(kinds(prsInWorkout(PULLUP, [moreReps], p), moreReps.id)).toEqual(['reps']);
    const belt = set({ weight_kg: 5, reps: 8, bodyweight_kg: 80, w: 'w2' });
    // First added weight: no earlier "added" record, but it beats body weight alone for 8 reps.
    expect(kinds(prsInWorkout(PULLUP, [belt], p), belt.id)).toEqual(['rep8']);
  });

  it('badges less assistance, with or without a body weight snapshot', () => {
    const p = bestsFor(ASSISTED, [set({ weight_kg: 30, reps: 8, w: 'w1' })]);
    const s = set({ weight_kg: 25, reps: 8, bodyweight_kg: 80, w: 'w2' });
    expect(kinds(prsInWorkout(ASSISTED, [s], p), s.id)).toEqual(['assist8']);
    // Less assistance but fewer reps than the 8-rep record: beats the 5-rep one.
    const t = set({ weight_kg: 20, reps: 5, w: 'w2' });
    expect(kinds(prsInWorkout(ASSISTED, [t], p), t.id)).toEqual(['assist5']);
  });

  it('badges longer holds and better runs', () => {
    const p = bestsFor(PLANK, [set({ duration_s: 60, w: 'w1' })]);
    const s = set({ duration_s: 75, w: 'w2' });
    expect(kinds(prsInWorkout(PLANK, [s], p), s.id)).toEqual(['duration']);
    const rp = bestsFor(RUN, [set({ distance_m: 5000, duration_s: 1500, w: 'w1' })]);
    const r = set({ distance_m: 5000, duration_s: 1450, w: 'w2' });
    expect(kinds(prsInWorkout(RUN, [r], rp), r.id)).toEqual(['pace']);
  });
});

describe('prsByWorkout', () => {
  it('judges every workout against the ones before it', () => {
    const w1 = set({ weight_kg: 100, reps: 5, w: 'w1' });
    const w2 = set({ weight_kg: 105, reps: 5, w: 'w2' });
    const w3 = set({ weight_kg: 100, reps: 5, w: 'w3' });
    const all = prsByWorkout(LOADED, [w1, w2, w3]);
    expect([...all.keys()]).toEqual(['w2']);
    // Delete w2 (PRs are derived): w3 ties w1, so nothing.
    expect(prsByWorkout(LOADED, [w1, w3]).size).toBe(0);
  });
});

describe('wording', () => {
  it('describes a hit in the new record unit', () => {
    const p = bestsFor(LOADED, [set({ weight_kg: 98, reps: 1, w: 'w1' })]);
    const s = set({ weight_kg: 102, reps: 1, w: 'w2' });
    const hit = prsInWorkout(LOADED, [s], p).get(s.id)!;
    expect(describeHit(hit[0], 'lb')).toBe('new est. 1RM 102 kg (was 98 kg)');
    expect(badgeText(hit)).toBe('🏆 Est. 1RM +2');
  });

  it('formats bodyweight rep records and assistance', () => {
    const bw = candidates(PUSHUP, set({ reps: 10 })).find((x) => x.kind === 'rep')!;
    expect(formatRecordValue(bw, 'kg')).toBe('BW');
    const belt = candidates(PULLUP, set({ weight_kg: 10, reps: 5 })).find((x) => x.kind === 'rep')!;
    expect(formatRecordValue(belt, 'kg')).toBe('BW +10 kg');
    const none = candidates(ASSISTED, set({ weight_kg: 0, reps: 5 }))[0];
    expect(formatRecordValue(none, 'kg')).toBe('none');
  });
});

describe('weight + time (carries)', () => {
  const CARRY: PrExercise = { log_type: 'weight_duration', load_type: 'per_hand' };

  it('records the heaviest load and the longest time, only for sets that lasted', () => {
    expect(candidates(CARRY, set({ weight_kg: 32, duration_s: 60 })).map((r) => `${r.kind}:${r.value}`)).toEqual(['duration:60', 'heaviest:32']);
    expect(candidates(CARRY, set({ duration_s: 45 })).map((r) => r.kind)).toEqual(['duration']);
    expect(candidates(CARRY, set({ weight_kg: 32 }))).toEqual([]);
  });

  it('keeps heaviest and longest as separate bests', () => {
    const bests = bestsFor(CARRY, [set({ weight_kg: 40, duration_s: 30 }), set({ weight_kg: 24, duration_s: 90 })]);
    const values = [...bests.values()].map((r) => `${r.kind}:${r.value}`).sort();
    expect(values).toEqual(['duration:90', 'heaviest:40']);
  });
});
