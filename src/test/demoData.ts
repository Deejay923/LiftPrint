/**
 * A deterministic demo history for the emulator: 17 weeks of push / pull / legs (Aug–Nov 2026),
 * built into a database and exported as a normal backup. The Maestro flow history-demo.yaml
 * imports it with Profile → Import backup → Replace.
 *
 * NEVER import it on a real phone: Replace wipes your data, Merge mixes fake sessions into your
 * real history and PRs. Every workout is named "DEMO …" so it's obvious if it ever lands there.
 *
 * Covers: progression with stalls and a deload week, a missed day, warm-ups (never PRs), drop and
 * rest-pause sets, a one-arm lift with a weaker side, weighted and assisted pull-ups, a kg-only
 * machine on an lb account, cardio with machine settings, workout notes, and months of history
 * for the History list's month headers and paging.
 */
import { seedExerciseId } from '@/data/exercises';
import { exportBackup, type Backup } from '@/db/backup';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db, SetType } from '@/db/types';
import { kmhFrom } from '@/lib/cardio';
import { toKg } from '@/lib/units';

export const DEMO_FIRST_DAY = '2026-08-03'; // a Monday
export const DEMO_WEEKS = 17;
export const DEMO_DELOAD_WEEK = 8;
/** Friday of this week is skipped (a missed day). */
export const DEMO_MISSED_LEGS_WEEK = 12;
export const DEMO_BODYWEIGHT_KG = 82;

const id = (...parts: (string | number)[]) => `demo-${parts.join('-')}`;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Rounds to a plate-friendly 5 lb. */
const r5 = (lb: number) => Math.round(lb / 5) * 5;

export interface DemoSet {
  type?: SetType;
  lb?: number;
  kg?: number;
  reps?: number;
  left?: number;
  right?: number;
  bodyweight?: boolean;
  durationS?: number;
  distanceM?: number;
  incline?: number;
  mph?: number;
  resistance?: number;
}

export interface DemoExercise {
  slug: string;
  sets: DemoSet[];
  notes?: string;
}

/** The planned weight for week w: +step every `every` weeks, 85% on the deload week. */
function progress(start: number, step: number, every: number, w: number): number {
  const base = start + step * Math.floor(w / every);
  return w === DEMO_DELOAD_WEEK ? r5(base * 0.85) : base;
}

function push(w: number): DemoExercise[] {
  const bench = progress(155, 5, 2, w);
  // Stalls on weeks 10–11: same weight, a rep short.
  const stall = w === 10 || w === 11;
  return [
    {
      slug: 'barbell-bench-press',
      sets: [
        { type: 'warmup', lb: 95, reps: 10 },
        { type: 'warmup', lb: r5(bench * 0.75), reps: 5 },
        { lb: bench, reps: stall ? 7 : 8 },
        { lb: bench, reps: stall ? 7 : 8 },
        { lb: bench, reps: stall ? 6 : 7 },
      ],
    },
    { slug: 'overhead-press', sets: [{ lb: progress(85, 5, 3, w), reps: 8 }, { lb: progress(85, 5, 3, w), reps: 7 }, { lb: progress(85, 5, 3, w), reps: 6 }] },
    { slug: 'lateral-raise', sets: [{ lb: progress(20, 5, 6, w), reps: 12 }, { lb: progress(20, 5, 6, w), reps: 12 }, { lb: progress(20, 5, 6, w), reps: 10 }] },
    {
      slug: 'tricep-pushdown',
      sets: [{ lb: progress(50, 5, 4, w), reps: 12 }, { lb: progress(50, 5, 4, w), reps: 10 }, { type: 'drop', lb: r5(progress(50, 5, 4, w) * 0.7), reps: 12 }],
    },
  ];
}

function pull(w: number): DemoExercise[] {
  const added = w < 4 ? 0 : w < 10 ? 10 : 25;
  return [
    { slug: 'pull-up', sets: [{ lb: added, reps: 8, bodyweight: true }, { lb: added, reps: 7, bodyweight: true }, { lb: added, reps: 6, bodyweight: true }] },
    { slug: 'barbell-row', sets: [{ lb: progress(135, 5, 2, w), reps: 8 }, { lb: progress(135, 5, 2, w), reps: 8 }, { lb: progress(135, 5, 2, w), reps: 8 }] },
    {
      slug: 'dumbbell-row',
      notes: w === 5 ? 'Left side felt weaker again, matched reps.' : undefined,
      // One arm at a time: the left (weaker) side lags by a rep.
      sets: [
        { lb: progress(50, 5, 4, w), left: 9, right: 10 },
        { lb: progress(50, 5, 4, w), left: 8, right: 9 },
      ],
    },
    // Assisted pull-ups on alternate weeks, assistance dropping (lower is harder).
    ...(w % 2 === 0 ? [{ slug: 'assisted-pull-up', sets: [{ lb: Math.max(30, 70 - 5 * (w / 2)), reps: 8 }, { lb: Math.max(30, 70 - 5 * (w / 2)), reps: 8 }] }] : []),
    {
      slug: 'dumbbell-curl',
      sets: [{ lb: progress(25, 5, 5, w), reps: 10 }, { lb: progress(25, 5, 5, w), reps: 9 }, { type: 'rest_pause', lb: progress(25, 5, 5, w), reps: 4 }],
    },
  ];
}

function legs(w: number): DemoExercise[] {
  const squat = progress(185, 10, 3, w);
  const cardio: DemoExercise =
    w % 2 === 0
      ? { slug: 'incline-walk', sets: [{ durationS: 20 * 60, distanceM: 1609.344 * (1 + w * 0.02), incline: 12, mph: 3 + (w >= 8 ? 0.2 : 0) }] }
      : { slug: 'rowing-machine', sets: [{ durationS: 480 - w * 3, distanceM: 2000, resistance: 5 }] };
  return [
    {
      slug: 'back-squat',
      sets: [
        { type: 'warmup', lb: 135, reps: 8 },
        { lb: squat, reps: 6 },
        { lb: squat, reps: 6 },
        { lb: squat, reps: 5 },
      ],
    },
    { slug: 'romanian-deadlift', sets: [{ lb: progress(155, 10, 4, w), reps: 8 }, { lb: progress(155, 10, 4, w), reps: 8 }] },
    // A kg-only machine on an lb account.
    { slug: 'leg-press', sets: [{ kg: 100 + 10 * Math.floor(w / 4), reps: 12 }, { kg: 100 + 10 * Math.floor(w / 4), reps: 10 }] },
    cardio,
  ];
}

/** Saturday runs every third week. */
function run(w: number): DemoExercise[] {
  return [{ slug: 'outdoor-run', sets: [{ durationS: 1800 - w * 10, distanceM: 1609.344 * 3 }] }];
}

export interface DemoWorkout {
  id: string;
  name: string;
  date: string;
  exercises: DemoExercise[];
  notes?: string;
}

export function demoWorkouts(): DemoWorkout[] {
  const out: DemoWorkout[] = [];
  for (let w = 0; w < DEMO_WEEKS; w++) {
    const monday = addDays(DEMO_FIRST_DAY, w * 7);
    out.push({ id: id('push', w), name: 'DEMO Push', date: monday, exercises: push(w), notes: w === DEMO_DELOAD_WEEK ? 'Deload week: 85%.' : undefined });
    out.push({ id: id('pull', w), name: 'DEMO Pull', date: addDays(monday, 2), exercises: pull(w) });
    if (w !== DEMO_MISSED_LEGS_WEEK) out.push({ id: id('legs', w), name: 'DEMO Legs', date: addDays(monday, 4), exercises: legs(w) });
    if (w % 3 === 2) out.push({ id: id('run', w), name: 'DEMO Run', date: addDays(monday, 5), exercises: run(w) });
  }
  return out;
}

/** Writes the demo workouts into a migrated database. */
export async function buildDemoDb(db: Db): Promise<void> {
  await migrateDb(db);
  await saveSettings(db, {
    onboarded: true,
    unit: 'lb',
    heightUnit: 'in',
    profile: { sex: 'male', age: 30, heightCm: 178, weightKg: DEMO_BODYWEIGHT_KG, activity: 'moderate', goal: 'gain' },
  });
  await insertWorkouts(db, demoWorkouts());
  await insertDemoLogs(db);
}

/** Week of the DEMO history in which the calorie goal goes up (the goal-tick change on Progress). */
export const DEMO_GOAL_CHANGE_WEEK = 8;

/**
 * Weigh-ins (Mon, Wed, Fri; a slow lean gain with some wobble) and food (Mon–Fri, two entries a day)
 * for the Progress charts, plus a calorie-goal change halfway. Dates are fixed, not relative to
 * today, so the 'All' range shows them whenever the flow runs.
 */
export async function insertDemoLogs(db: Db): Promise<void> {
  const wobble = [0.6, -0.4, 0.2];
  for (let w = 0; w < DEMO_WEEKS; w++) {
    const monday = addDays(DEMO_FIRST_DAY, w * 7);
    for (let i = 0; i < 3; i++) {
      const date = addDays(monday, i * 2);
      const lb = Math.round((180 + w * 0.4 + wobble[i]) * 10) / 10;
      const at = `${date}T12:00:00.000Z`;
      await db.runAsync(
        `INSERT INTO body_weights (id, date, weight_kg, weight_input, input_unit, source, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'lb', 'app', ?, ?)`,
        id('weight', w, i), date, toKg(lb, 'lb'), lb, at, at,
      );
    }
    for (let d = 0; d < 5; d++) {
      const date = addDays(monday, d);
      const at = `${date}T18:00:00.000Z`;
      const meals: [string, string, number, number][] = [
        ['lunch', 'DEMO Chicken and rice', 850 + ((w * 3 + d) % 4) * 50, 55],
        ['dinner', 'DEMO Pasta bowl', 1300 + ((w + d * 2) % 5) * 60, 70],
      ];
      for (let m = 0; m < meals.length; m++) {
        const [meal, name, kcal, protein] = meals[m];
        await db.runAsync(
          `INSERT INTO diary_entries (id, date, meal, name, kcal, protein, carbs, fat, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id('food', w, d, m), date, meal, name, kcal, protein, Math.round(kcal * 0.11), Math.round(kcal * 0.03), at, at,
        );
      }
    }
  }
  // Health Connect days (every day of the 17 weeks) and a waist reading every Monday, for the Health
  // cards and the waist chart. Steps vary with the weekday, sleep with the week, body fat is read
  // on Mondays only (a reading, not a daily value); active calories and VO2 max are left empty on
  // purpose, so the flow can also check that a card without data stays hidden.
  for (let w = 0; w < DEMO_WEEKS; w++) {
    const monday = addDays(DEMO_FIRST_DAY, w * 7);
    for (let d = 0; d < 7; d++) {
      const date = addDays(monday, d);
      const at = `${date}T23:00:00.000Z`;
      await db.runAsync(
        `INSERT INTO health_days (date, steps, resting_hr, sleep_min, body_fat_pct, distance_m, lean_mass_kg, body_water_kg, bone_mass_kg, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        date,
        6000 + ((w * 5 + d * 3) % 7) * 700,
        58 - Math.floor(w / 6) + (d % 3),
        400 + ((w + d * 2) % 6) * 12,
        d === 0 ? Math.round((19.5 - w * 0.05) * 10) / 10 : null,
        4000 + ((w * 5 + d * 3) % 7) * 500,
        d === 0 ? Math.round((62 + w * 0.05) * 10) / 10 : null,
        d === 0 ? 45.2 : null,
        d === 0 ? 3.1 : null,
        at, at,
      );
    }
    const at = `${monday}T12:00:00.000Z`;
    const inches = Math.round((34 + w * 0.05 - (w % 4) * 0.1) * 10) / 10;
    await db.runAsync(
      `INSERT INTO body_measurements (id, date, waist_cm, waist_input, input_unit, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'in', ?, ?)`,
      id('waist', w), monday, inches * 2.54, inches, at, at,
    );
  }
  // Two watch sessions on Thu 26 Nov 2026 (the day the Health flow pages to): a 40-minute walk that
  // counts toward the weekly score and a 20-minute Sauna that doesn't (under 30 minutes).
  for (const [sid, type, title, start, end] of [
    ['walk', 79, null, '2026-11-26T14:00:00.000Z', '2026-11-26T14:40:00.000Z'],
    ['sauna', 0, 'Sauna', '2026-11-26T16:00:00.000Z', '2026-11-26T16:20:00.000Z'],
  ] as const) {
    await db.runAsync(
      `INSERT INTO watch_sessions (id, date, start_time, end_time, exercise_type, title, source, auto_recorded, created_at, updated_at)
       VALUES (?, '2026-11-26', ?, ?, ?, ?, 'demo', 0, ?, ?)`,
      id('watch', sid), start, end, type, title, start, start,
    );
  }
  // migrateDb seeded one goal_history row dated 'today'; move it to the first day (UPDATE leaves
  // no tombstone, DELETE would) and add the later change.
  const at = '2026-08-03T00:00:00.000Z';
  await db.runAsync(`UPDATE goal_history SET date = ?, kcal = 2500, updated_at = ?, created_at = ?`, DEMO_FIRST_DAY, at, at);
  await db.runAsync(
    `INSERT INTO goal_history (date, kcal, protein, carbs, fat, created_at, updated_at)
     SELECT ?, 2900, protein, carbs, fat, ?, ? FROM goal_history LIMIT 1`,
    addDays(DEMO_FIRST_DAY, DEMO_GOAL_CHANGE_WEEK * 7), at, at,
  );
}

/** Inserts finished workouts (all sets ticked) into a migrated database. Shared with the seed backup. */
export async function insertWorkouts(db: Db, workouts: readonly DemoWorkout[]): Promise<void> {
  for (const wk of workouts) {
    // 5 pm US Eastern / 2 pm Pacific: the same calendar day in any US time zone.
    const start = `${wk.date}T21:00:00.000Z`;
    const end = new Date(new Date(start).getTime() + 65 * 60_000).toISOString();
    await db.runAsync(
      `INSERT INTO workouts (id, name, started_at, ended_at, local_date, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'done', ?, ?)`,
      wk.id, wk.name, start, end, wk.date, wk.notes ?? null, end, end,
    );
    for (let e = 0; e < wk.exercises.length; e++) {
      const ex = wk.exercises[e];
      const weId = `${wk.id}-e${e}`;
      await db.runAsync(
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        weId, wk.id, seedExerciseId(ex.slug), e, ex.notes ?? null, end, end,
      );
      for (let s = 0; s < ex.sets.length; s++) {
        const d = ex.sets[s];
        const typed = d.kg ?? d.lb ?? null;
        const unit = d.kg != null ? 'kg' : d.lb != null ? 'lb' : null;
        await db.runAsync(
          `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, weight_input, input_unit, reps, reps_left, reps_right,
             bodyweight_kg, duration_s, distance_m, incline_pct, speed_kmh, resistance, completed, completed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          `${weId}-s${s}`, weId, s, d.type ?? 'working',
          typed == null ? null : unit === 'kg' ? typed : toKg(typed, 'lb'), typed, unit,
          d.reps ?? null, d.left ?? null, d.right ?? null,
          d.bodyweight ? DEMO_BODYWEIGHT_KG : null,
          d.durationS ?? null, d.distanceM ?? null, d.incline ?? null, d.mph == null ? null : kmhFrom(d.mph, 'mi'), d.resistance ?? null,
          end, end, end,
        );
      }
    }
  }
}

export async function buildDemoBackup(db: Db): Promise<Backup> {
  await buildDemoDb(db);
  const backup = await exportBackup(db);
  // A fixed export time keeps the committed fixture stable between runs.
  return { ...backup, exportedAt: '2026-12-01T00:00:00.000Z' };
}
