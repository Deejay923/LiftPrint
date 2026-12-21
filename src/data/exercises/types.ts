import type { LoadType, LogType } from '@/db/types';

export type Muscle =
  | 'chest'
  | 'lats'
  | 'upper_back'
  | 'lower_back'
  | 'shoulders'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'traps'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors'
  | 'abductors'
  | 'cardio';

export type MuscleGroup = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Legs' | 'Core' | 'Cardio';

export const MUSCLE_GROUP: Record<Muscle, MuscleGroup> = {
  chest: 'Chest',
  lats: 'Back',
  upper_back: 'Back',
  lower_back: 'Back',
  traps: 'Back',
  shoulders: 'Shoulders',
  rear_delts: 'Shoulders',
  biceps: 'Arms',
  triceps: 'Arms',
  forearms: 'Arms',
  abs: 'Core',
  obliques: 'Core',
  quads: 'Legs',
  hamstrings: 'Legs',
  glutes: 'Legs',
  calves: 'Legs',
  adductors: 'Legs',
  abductors: 'Legs',
  cardio: 'Cardio',
};

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest',
  lats: 'Lats',
  upper_back: 'Upper back',
  lower_back: 'Lower back',
  shoulders: 'Shoulders',
  rear_delts: 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  traps: 'Traps',
  abs: 'Abs',
  obliques: 'Obliques',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  adductors: 'Adductors',
  abductors: 'Abductors',
  cardio: 'Cardio',
};

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'plate_loaded'
  | 'bodyweight'
  | 'ez_bar'
  | 'smith'
  | 'kettlebell'
  | 'sandbag'
  | 'cardio_machine'
  | 'other';

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  cable: 'Cable',
  machine: 'Machine',
  plate_loaded: 'Plate-loaded',
  bodyweight: 'Bodyweight',
  ez_bar: 'EZ bar',
  smith: 'Smith machine',
  kettlebell: 'Kettlebell',
  sandbag: 'Sandbag',
  cardio_machine: 'Cardio machine',
  other: 'Other',
};

export interface SeedExercise {
  slug: string;
  name: string;
  primary: Muscle;
  secondary?: Muscle[];
  equipment: Equipment;
  logType?: LogType;
  /** Multi-joint lift: gets the "compound" scheme, failure window and warm-up offer by default. */
  compound?: boolean;
  /** One side at a time: logged as separate left and right reps. */
  unilateral?: boolean;
  /**
   * Only when it differs from the equipment default (dumbbell/kettlebell → per_hand, else total):
   * one dumbbell for the whole load → total; body weight plus added → bodyweight_plus; assistance
   * subtracted from body weight → assisted.
   */
  loadType?: LoadType;
  /** One end of a bar in a landmine pivot: no plates-per-side readout. */
  landmine?: boolean;
  steps?: string[];
  cues?: string[];
  mistakes?: string[];
  /** Extra search words ("hyperextension", "iso lateral"): found by search, never shown. */
  aliases?: string[];
}

export function seedExerciseId(slug: string): string {
  return `seed:${slug}`;
}
