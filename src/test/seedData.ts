/**
 * The SEED backup: the small starting state Maestro flows import instead of building it through
 * the UI. Each item here is created through the UI by exactly one flow, which tests that path:
 *  - a finished bench workout (135 lb × 10)  → log-workout.yaml logs and finishes one
 *  - the "Chest" routine (Heavy compound bench) → routine.yaml builds one
 *  - the "Zebra bar" food with a barcode and a second serving → food-diary.yaml creates one
 * Everyone else imports this with subflows/seed.yaml. Add to it rather than tapping data in.
 *
 * EMULATOR ONLY, like the DEMO backup: it's imported with Replace, which wipes the phone's data.
 * Rows saved through the app's own functions get random ids: the fixture test stubs newId so the
 * committed file stays byte-stable, and servings carry fixed ids here.
 */
import { seedExerciseId } from '@/data/exercises';
import { exportBackup, type Backup } from '@/db/backup';
import { createFood } from '@/db/foods';
import { saveRoutine } from '@/db/routines';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { per100FromLabel } from '@/lib/nutrition';
import { builtinScheme, SCHEME_IDS } from '@/lib/schemes';

import { insertWorkouts } from './demoData';

export const SEED_WORKOUT_DATE = '2026-12-01';
export const SEED_FOOD_BARCODE = '3017620422003';

export async function buildSeedDb(db: Db): Promise<void> {
  await migrateDb(db);
  // What quick-start leaves: onboarded, lb and ft/in, default goals.
  await saveSettings(db, { onboarded: true, unit: 'lb', heightUnit: 'in' });

  await insertWorkouts(db, [
    {
      id: 'seed-bench',
      name: 'Evening workout',
      date: SEED_WORKOUT_DATE,
      exercises: [{ slug: 'barbell-bench-press', sets: [{ lb: 135, reps: 10 }] }],
    },
  ]);

  const heavy = builtinScheme(SCHEME_IDS.heavy)!;
  await saveRoutine(db, {
    id: null,
    name: 'Chest',
    notes: null,
    folder: null,
    exercises: [
      {
        exercise_id: seedExerciseId('barbell-bench-press'),
        notes: null,
        scheme_id: heavy.id,
        // As the routine builder copies a scheme's sets.
        sets: heavy.sets.map((s) => ({ ...s, rir: s.rir ?? null })),
      },
    ],
  });

  // As food-diary.yaml creates it: 200 kcal per 50 g bar, plus "2 bars" = 100 g.
  await createFood(db, {
    name: 'Zebra bar',
    brand: null,
    barcode: SEED_FOOD_BARCODE,
    base: 'g',
    ...per100FromLabel({ kcal: 200, protein: 0, carbs: 0, fat: 0, fiber: null }, 50),
    servings: [
      { id: 'seedbar1', label: '1 bar', amount: 50 },
      { id: 'seedbar2', label: '2 bars', amount: 100 },
    ],
  });
}

export async function buildSeedBackup(db: Db): Promise<Backup> {
  await buildSeedDb(db);
  const backup = await exportBackup(db);
  // A fixed export time keeps the committed fixture stable between runs.
  return { ...backup, exportedAt: '2026-12-01T00:00:00.000Z' };
}
