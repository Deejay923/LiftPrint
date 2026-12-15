/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { dataBounds, finishedWorkoutDates, nutritionDays, trainingDays, trainingSets } from '../progress';
import { migrateDb } from '../schema';
import type { Db } from '../types';

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

const TS = `'2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z'`;

async function exercise(db: Db, id: string, muscle: string, extra = '', logType = 'weight_reps') {
  await db.runAsync(
    `INSERT INTO exercises (id, name, primary_muscle, secondary_muscles, equipment, log_type, load_type, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'barbell', ?, 'total', ${TS})`,
    id,
    id,
    muscle,
    extra || '[]',
    logType,
  );
}

async function workout(db: Db, id: string, date: string, status: string, exerciseId: string, sets: [string, number][]) {
  await db.runAsync(
    `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ${TS})`,
    id,
    id,
    `${date}T10:00:00Z`,
    date,
    status,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES (?, ?, ?, 0, ${TS})`,
    `we-${id}`,
    id,
    exerciseId,
  );
  let i = 0;
  for (const [type, completed] of sets) {
    await db.runAsync(
      `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, reps, completed, created_at, updated_at)
       VALUES (?, ?, ?, ?, 100, 5, ?, ${TS})`,
      `${id}-s${i}`,
      `we-${id}`,
      i++,
      type,
      completed,
    );
  }
}

async function food(db: Db, id: string, date: string, kcal: number, protein: number) {
  await db.runAsync(
    `INSERT INTO diary_entries (id, date, meal, name, kcal, protein, created_at, updated_at) VALUES (?, ?, 'lunch', 'x', ?, ?, ${TS})`,
    id,
    date,
    kcal,
    protein,
  );
}

describe('progress queries', () => {
  it('sums the diary per day and honours the range', async () => {
    const db = await freshDb();
    await food(db, 'a', '2026-12-01', 500, 30);
    await food(db, 'b', '2026-12-01', 700, 20);
    await food(db, 'c', '2026-12-03', 300, 10);
    await food(db, 'd', '2026-11-30', 999, 99); // before the range
    await food(db, 'e', '2026-12-04', 999, 99); // after the range
    expect(await nutritionDays(db, '2026-12-01', '2026-12-03')).toEqual([
      { date: '2026-12-01', kcal: 1200, protein: 50, entries: 2 },
      { date: '2026-12-03', kcal: 300, protein: 10, entries: 1 },
    ]);
  });

  it('returns only completed sets of finished workouts in range', async () => {
    const db = await freshDb();
    await exercise(db, 'bench', 'chest', '["triceps"]');
    await workout(db, 'done-in', '2026-12-02', 'done', 'bench', [['working', 1], ['working', 0], ['warmup', 1]]);
    await workout(db, 'active', '2026-12-02', 'active', 'bench', [['working', 1]]);
    await workout(db, 'done-out', '2026-11-01', 'done', 'bench', [['working', 1]]);
    const sets = await trainingSets(db, '2026-12-01', '2026-12-31');
    expect(sets.map((s) => [s.date, s.type, s.primary_muscle, s.secondary_muscles, s.load_type])).toEqual([
      ['2026-12-02', 'working', 'chest', '["triceps"]', 'total'],
      ['2026-12-02', 'warmup', 'chest', '["triceps"]', 'total'],
    ]);
  });

  it('lists finished workout dates only', async () => {
    const db = await freshDb();
    await exercise(db, 'bench', 'chest');
    await workout(db, 'w1', '2026-12-02', 'done', 'bench', []);
    await workout(db, 'w2', '2026-12-02', 'done', 'bench', []);
    await workout(db, 'w3', '2026-12-03', 'active', 'bench', []);
    await workout(db, 'w4', '2026-10-03', 'done', 'bench', []);
    expect(await finishedWorkoutDates(db, '2026-12-01', '2026-12-31')).toEqual(['2026-12-02', '2026-12-02']);
  });

  it('finds where each kind of data starts, and the last weigh-in', async () => {
    const db = await freshDb();
    expect(await dataBounds(db)).toEqual({ firstFood: null, firstWorkout: null, firstWeighIn: null, lastWeighIn: null });
    await food(db, 'a', '2026-12-05', 1, 1);
    for (const [id, date] of [['bw1', '2026-11-20'], ['bw2', '2026-12-01']]) {
      await db.runAsync(
        `INSERT INTO body_weights (id, date, weight_kg, source, created_at, updated_at) VALUES (?, ?, 80, 'app', ${TS})`,
        id,
        date,
      );
    }
    await exercise(db, 'bench', 'chest');
    await workout(db, 'active', '2026-01-01', 'active', 'bench', []); // unfinished: ignored
    await workout(db, 'done', '2026-12-03', 'done', 'bench', []);
    expect(await dataBounds(db)).toEqual({
      firstFood: '2026-12-05',
      firstWorkout: '2026-12-03',
      firstWeighIn: '2026-11-20',
      lastWeighIn: '2026-12-01',
    });
  });
});

describe('trainingDays', () => {
  it('lists distinct dates of finished workouts that have a completed set', async () => {
    const db = await freshDb();
    await exercise(db, 'bench', 'chest');
    await workout(db, 'a', '2026-12-07', 'done', 'bench', [['working', 1]]);
    await workout(db, 'a2', '2026-12-07', 'done', 'bench', [['working', 1]]); // same day
    await workout(db, 'b', '2026-12-08', 'done', 'bench', [['working', 0]]); // nothing completed
    await workout(db, 'c', '2026-12-09', 'active', 'bench', [['working', 1]]); // not finished
    await workout(db, 'd', '2026-12-10', 'done', 'bench', [['warmup', 0], ['working', 1]]);
    await workout(db, 'e', '2026-12-20', 'done', 'bench', [['working', 1]]); // out of range
    expect(await trainingDays(db, '2026-12-07', '2026-12-13')).toEqual(['2026-12-07', '2026-12-10']);
  });
});
