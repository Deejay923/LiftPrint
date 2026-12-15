/**
 * @jest-environment node
 */
import { addDays, toLocalDate } from '@/lib/dates';
import { pickTips } from '@/lib/tips';
import { createTestDb } from '@/test/nodeDb';

import { migrateDb } from '../schema';
import { loadSettings, saveSettings } from '../settings';
import { loadTipInputs } from '../tips';
import type { Db } from '../types';

const TODAY = '2026-12-14';
const ago = (n: number) => addDays(TODAY, -n);
const TS = `'2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z'`;
const GOALS = { kcal: 2200, protein: 150, carbs: 230, fat: 65 };

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

async function exercise(db: Db, id: string, muscle: string, logType = 'weight_reps') {
  await db.runAsync(
    `INSERT INTO exercises (id, name, primary_muscle, secondary_muscles, equipment, log_type, load_type, created_at, updated_at)
     VALUES (?, ?, ?, '[]', 'barbell', ?, 'total', ${TS})`,
    id,
    id,
    muscle,
    logType,
  );
}

async function workout(db: Db, id: string, date: string, exerciseId: string, kg: number, status = 'done') {
  await db.runAsync(
    `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ${TS})`,
    id,
    id,
    `${date}T10:00:00.000Z`,
    date,
    status,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES (?, ?, ?, 0, ${TS})`,
    `we-${id}`,
    id,
    exerciseId,
  );
  await db.runAsync(
    `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, reps, completed, created_at, updated_at)
     VALUES (?, ?, 0, 'working', ?, 5, 1, ${TS})`,
    `${id}-s0`,
    `we-${id}`,
    kg,
  );
}

async function food(db: Db, id: string, date: string, meal: string, kcal: number, protein: number) {
  await db.runAsync(
    `INSERT INTO diary_entries (id, date, meal, name, kcal, protein, created_at, updated_at) VALUES (?, ?, ?, 'x', ?, ?, ${TS})`,
    id,
    date,
    meal,
    kcal,
    protein,
  );
}

const load = (db: Db, hour = 12) => loadTipInputs(db, new Date(2026, 11, 14, hour), TODAY, 1, GOALS);

describe('loadTipInputs', () => {
  it('reads strength sets and finished workout dates, not unfinished workouts or cardio', async () => {
    const db = await freshDb();
    await exercise(db, 'bench', 'chest');
    await exercise(db, 'run', 'cardio', 'distance_duration');
    await workout(db, 'a', ago(3), 'bench', 80);
    await workout(db, 'b', ago(1), 'run', 0);
    await workout(db, 'c', ago(2), 'bench', 80, 'active');
    const i = await load(db);
    expect([...i.workoutDates].sort()).toEqual([ago(3), ago(1)].sort());
    expect(i.sets.map((s) => s.primary_muscle)).toEqual(['chest', 'cardio'].slice(0, i.sets.length));
    expect(i.stall.map((c) => c.exerciseId)).toEqual(['bench']);
    expect(i.stall[0].sessions).toHaveLength(1);
  });

  it('resolves the streak target from the setting, else the program size, else 3', async () => {
    const db = await freshDb();
    await exercise(db, 'bench', 'chest');
    expect((await load(db)).streakTarget).toBe(3);
    expect((await loadTipInputs(db, new Date(2026, 11, 14, 12), TODAY, 1, GOALS, 5)).streakTarget).toBe(5);
    expect((await loadTipInputs(db, new Date(2026, 11, 14, 12), TODAY, 1, GOALS, 0)).streakTarget).toBe(0);
    for (const [id, pos] of [['r1', 0], ['r2', 1], ['r3', 2], ['r4', 3]] as const) {
      await db.runAsync(
        `INSERT INTO routines (id, name, folder, position, created_at, updated_at) VALUES (?, ?, 'PPL', ?, ${TS})`,
        id,
        id,
        pos,
      );
    }
    await db.runAsync(`INSERT INTO workouts (id, name, routine_id, started_at, local_date, status, created_at, updated_at)
      VALUES ('w1', 'w1', 'r1', '2026-12-10T10:00:00Z', '2026-12-10', 'done', ${TS})`);
    expect((await load(db)).streakTarget).toBe(4);
  });

  it('flags a stalled lift end to end', async () => {
    const db = await freshDb();
    await exercise(db, 'bench', 'chest');
    await workout(db, 'a', ago(21), 'bench', 80);
    await workout(db, 'b', ago(14), 'bench', 80);
    await workout(db, 'c', ago(7), 'bench', 80);
    await workout(db, 'd', ago(2), 'bench', 80);
    const tips = pickTips(await load(db), { dismissed: { date: '', ids: [] }, off: [] });
    expect(tips.map((t) => t.id)).toContain('stall:bench');
  });

  it("counts today's protein and yesterday's meals against yesterday's goal", async () => {
    const db = await freshDb();
    await food(db, 'f1', TODAY, 'lunch', 600, 40);
    await food(db, 'f2', TODAY, 'dinner', 500, 12);
    await food(db, 'f3', ago(1), 'lunch', 1000, 50);
    await food(db, 'f4', ago(1), 'lunch', 900, 50);
    await food(db, 'f5', ago(1), 'dinner', 1000, 50);
    const i = await load(db);
    expect(i.eatenToday).toEqual({ protein: 52 });
    expect(i.goalProtein).toBe(150);
    expect(i.yesterday).toEqual({ kcal: 2900, meals: 2, goalKcal: 2200 });
  });

  it('reports no food as null', async () => {
    const i = await load(await freshDb());
    expect(i.eatenToday).toBeNull();
    expect(i.yesterday).toBeNull();
  });
});

describe('tip settings', () => {
  it('start empty and round-trip', async () => {
    const db = await freshDb();
    const s0 = await loadSettings(db);
    expect(s0.tipsOff).toEqual([]);
    expect(s0.tipsDismissed).toEqual({ date: '', ids: [] });
    await saveSettings(db, { tipsOff: ['protein'], tipsDismissed: { date: toLocalDate(), ids: ['calories'] } });
    const s1 = await loadSettings(db);
    expect(s1.tipsOff).toEqual(['protein']);
    expect(s1.tipsDismissed.ids).toEqual(['calories']);
  });
});
