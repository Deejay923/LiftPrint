/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { migrateDb } from '../schema';
import { DEFAULT_SETTINGS } from '../settings';
import { firstScoreDay, loadWeeklyScore } from '../weeklyScore';

const TS = `'2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z'`;
// Monday 2026-12-14 is today; the week started that day.
const TODAY = '2026-12-16';

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('loadWeeklyScore', () => {
  it('scores the current week from food, workouts and weigh-ins', async () => {
    const db = await freshDb();
    await db.runAsync(
      `INSERT INTO exercises (id, name, primary_muscle, secondary_muscles, equipment, log_type, load_type, created_at, updated_at)
       VALUES ('bench', 'bench', 'chest', '[]', 'barbell', 'weight_reps', 'total', ${TS})`,
    );
    await db.runAsync(
      `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at)
       VALUES ('w', 'w', '2026-12-14T10:00:00Z', '2026-12-14', 'done', ${TS})`,
    );
    await db.runAsync(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES ('we', 'w', 'bench', 0, ${TS})`,
    );
    await db.runAsync(
      `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, reps, completed, created_at, updated_at)
       VALUES ('s', 'we', 0, 'working', 80, 5, 1, ${TS})`,
    );
    await db.runAsync(
      `INSERT INTO diary_entries (id, date, meal, name, kcal, protein, created_at, updated_at)
       VALUES ('f', '2026-12-15', 'lunch', 'x', 2200, 150, ${TS})`,
    );
    await db.runAsync(
      `INSERT INTO body_weights (id, date, weight_kg, weight_input, input_unit, source, created_at, updated_at)
       VALUES ('b', '2026-12-16', 80, 80, 'kg', 'app', ${TS})`,
    );

    const r = await loadWeeklyScore(db, TODAY, DEFAULT_SETTINGS);
    const cur = r.weeks[0];
    expect(cur.weekKey).toBe('2026-12-14');
    const by = (k: string) => cur.rows.find((x) => x.row === k)!;
    expect(by('workouts').count).toBe(1);
    expect(by('weighIns').count).toBe(1);
    expect(cur.rows.some((x) => x.row === 'logging')).toBe(false); // off by default
    expect(by('kcal').count).toBe(1);
    expect(by('protein').count).toBe(1);
    // First data day is Monday the 14th, so the week isn't scaled; Auto workouts with no program = 3.
    expect(r.targets.workouts).toBe(3);
    expect(by('workouts').target).toBe(3);
    expect(r.programFolder).toBeNull();
    expect(r.direction).toBeNull(); // no profile
    expect(r.weeks).toHaveLength(1); // nothing before the first data week
  });

  it('ignores Health Connect weigh-ins from before the app for the first data day', async () => {
    const db = await freshDb();
    await db.runAsync(
      `INSERT INTO body_weights (id, date, weight_kg, weight_input, input_unit, source, created_at, updated_at)
       VALUES ('old', '2025-06-01', 82, 82, 'kg', 'health_connect', ${TS})`,
    );
    await db.runAsync(
      `INSERT INTO diary_entries (id, date, meal, name, kcal, protein, created_at, updated_at)
       VALUES ('f', '2026-12-15', 'lunch', 'x', 2200, 150, ${TS})`,
    );
    expect(await firstScoreDay(db)).toBe('2026-12-15');
    const r = await loadWeeklyScore(db, TODAY, DEFAULT_SETTINGS);
    expect(r.weeks).toHaveLength(1);
    // Started on Tuesday: 6 days left, so Calories asks ceil(4 * 6 / 7) = 4 and Auto workouts ceil(3 * 6 / 7) = 3.
    expect(r.weeks[0].rows.find((x) => x.row === 'kcal')!.target).toBe(4);
    expect(r.weeks[0].rows.find((x) => x.row === 'workouts')!.target).toBe(3);
  });

  it('uses a program passed in instead of loading it', async () => {
    const db = await freshDb();
    const r = await loadWeeklyScore(db, TODAY, DEFAULT_SETTINGS, { folder: 'PPL', size: 4 });
    expect(r.targets.workouts).toBe(4);
    expect(r.programFolder).toBe('PPL');
  });

  it('gives an empty database one current week with every row at zero', async () => {
    const db = await freshDb();
    const r = await loadWeeklyScore(db, TODAY, DEFAULT_SETTINGS);
    expect(r.weeks).toHaveLength(1);
    expect(r.weeks[0].hitCount).toBe(0);
    expect(r.weeks[0].total).toBe(4);
  });
});
