/**
 * Built-in exercise library. Bump SEED_VERSION whenever any seed list changes so existing installs
 * pick up the edits (see seedExercises in src/db/schema.ts). Slugs are permanent ids: never
 * rename or reuse one, or history and backups will point at the wrong exercise.
 *
 * Split by muscle group so a chunk of new seeds edits one small file. Everything is re-exported
 * from here, so `@/data/exercises` imports keep working.
 *
 * Content is general guidance, not medical advice.
 */
import { ARMS_EXERCISES } from './arms';
import { BACK_EXERCISES } from './back';
import { CARDIO_EXERCISES } from './cardio';
import { CHEST_EXERCISES } from './chest';
import { CORE_EXERCISES } from './core';
import { LEGS_EXERCISES } from './legs';
import { SHOULDERS_EXERCISES } from './shoulders';
import { seedExerciseId, type SeedExercise } from './types';

export const SEED_VERSION = 17;

export const SEED_EXERCISES: SeedExercise[] = [
  ...CHEST_EXERCISES,
  ...BACK_EXERCISES,
  ...SHOULDERS_EXERCISES,
  ...ARMS_EXERCISES,
  ...LEGS_EXERCISES,
  ...CORE_EXERCISES,
  ...CARDIO_EXERCISES,
];

/** Extra search words per seed exercise id (aliases are never stored in the database). */
const ALIASES = new Map<string, string[]>(SEED_EXERCISES.filter((e) => e.aliases?.length).map((e) => [seedExerciseId(e.slug), e.aliases!]));

export function seedAliases(exerciseId: string): readonly string[] {
  return ALIASES.get(exerciseId) ?? [];
}

const LANDMINE_IDS = new Set(SEED_EXERCISES.filter((e) => e.landmine).map((e) => seedExerciseId(e.slug)));

/** A landmine seed (see SeedExercise.landmine). Custom exercises are never landmine. */
export function seedIsLandmine(exerciseId: string): boolean {
  return LANDMINE_IDS.has(exerciseId);
}

export * from './types';
export * from './flags';
export * from './movements';
