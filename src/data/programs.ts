/**
 * Starter programs. Adding one copies its routines into a folder of their own as ordinary,
 * editable routines. Built from seed slugs (a test checks they all exist).
 *
 * Set targets until 2b's schemes: compounds 3 × 5–8 with 2:30–3:00 rest, isolation 3 × 8–12
 * with 1:30, so everything sits inside a 5–12 hypertrophy range.
 */
import type { DraftSet, RoutineDraft } from '@/db/routines';
import type { Experience } from '@/lib/tdee';

import { SEED_EXERCISES, seedExerciseId } from './exercises';

/** A slug, or a slug with its own set count or rest. */
type Entry = string | { slug: string; sets?: number; rest?: number };

export interface ProgramRoutine {
  name: string;
  exercises: Entry[];
}

export interface Program {
  id: string;
  name: string;
  /** Who it suits, how often, how to rotate. */
  why: string;
  daysPerWeek: string;
  routines: ProgramRoutine[];
}

/** Heavy barbell lifts get the longer rest. */
const LONG_REST = new Set(['back-squat', 'front-squat', 'deadlift', 'barbell-bench-press', 'trap-bar-deadlift', 'romanian-deadlift']);

export const PROGRAMS: Program[] = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    daysPerWeek: '3 or 6 days a week',
    why:
      'Each day trains one set of movements: pressing (chest, shoulders, triceps), pulling (back, biceps) and legs. ' +
      'Run it 3 days a week for a full rotation, or 6 days (each twice) if you can recover from it. ' +
      'Just do the next one each time; Up next keeps track.',
    routines: [
      {
        name: 'Push',
        exercises: [
          'barbell-bench-press',
          'incline-dumbbell-press',
          'seated-dumbbell-press',
          'lateral-raise',
          'tricep-pushdown',
          'overhead-cable-extension',
        ],
      },
      {
        name: 'Pull',
        exercises: ['lat-pulldown', 'barbell-row', 'seated-cable-row', 'face-pull', 'barbell-curl', 'hammer-curl'],
      },
      {
        name: 'Legs',
        exercises: [
          'back-squat',
          'romanian-deadlift',
          'leg-press',
          'leg-curl',
          'leg-extension',
          { slug: 'standing-calf-raise', sets: 4 },
        ],
      },
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    daysPerWeek: '4 days a week',
    why:
      'Upper body one day, lower body the next, so every muscle gets trained twice a week with a rest day between. ' +
      'A good step up from full body once you can handle more volume. ' +
      'Rotate Upper A, Lower A, Upper B, Lower B, e.g. Mon/Tue/Thu/Fri.',
    routines: [
      {
        name: 'Upper A',
        exercises: ['barbell-bench-press', 'barbell-row', 'overhead-press', 'pull-up', 'barbell-curl', 'skull-crusher'],
      },
      {
        name: 'Lower A',
        exercises: ['back-squat', 'romanian-deadlift', 'leg-extension', 'lying-leg-curl', { slug: 'standing-calf-raise', sets: 4 }],
      },
      {
        name: 'Upper B',
        exercises: [
          'incline-dumbbell-press',
          'seated-cable-row',
          'lat-pulldown',
          'lateral-raise',
          'hammer-curl',
          'tricep-pushdown',
        ],
      },
      {
        name: 'Lower B',
        exercises: ['deadlift', 'bulgarian-split-squat', 'leg-press', 'leg-curl', { slug: 'seated-calf-raise', sets: 4 }, 'cable-crunch'],
      },
    ],
  },
  {
    id: 'full-body',
    name: 'Full body',
    daysPerWeek: '3 days a week',
    why:
      'Every session trains the whole body with a few big lifts, so each muscle gets worked three times a week. ' +
      'The best place to start if you are new or coming back, and it fits a busy week. ' +
      'Alternate A and B with a rest day between, e.g. Mon/Wed/Fri.',
    routines: [
      {
        name: 'Full body A',
        exercises: ['back-squat', 'barbell-bench-press', 'barbell-row', 'leg-curl', 'lateral-raise', 'dumbbell-curl'],
      },
      {
        name: 'Full body B',
        exercises: ['romanian-deadlift', 'overhead-press', 'lat-pulldown', 'leg-press', 'incline-dumbbell-press', 'tricep-pushdown'],
      },
    ],
  },
];

/** Which program to point a lifter at first, by experience. */
export function suggestedProgram(experience: Experience | null | undefined): string | null {
  if (experience === 'new' || experience === 'under1') return 'full-body';
  if (experience === '1to3') return 'upper-lower';
  if (experience === '3plus') return 'ppl';
  return null;
}

const COMPOUND = new Set(SEED_EXERCISES.filter((x) => x.compound).map((x) => x.slug));

export const entrySlug = (e: Entry) => (typeof e === 'string' ? e : e.slug);

export function plannedSetsFor(e: Entry): DraftSet[] {
  const slug = entrySlug(e);
  const compound = COMPOUND.has(slug);
  const rest = (typeof e === 'object' && e.rest) || (compound ? (LONG_REST.has(slug) ? 180 : 150) : 90);
  const count = (typeof e === 'object' && e.sets) || 3;
  return Array.from({ length: count }, () => ({
    type: 'working',
    rep_min: compound ? 5 : 8,
    rep_max: compound ? 8 : 12,
    to_failure: false,
    rest_after_s: rest,
  }));
}

/** The program's routines as drafts, ready for addRoutinesToFolder. */
export function programDrafts(p: Program): Omit<RoutineDraft, 'id' | 'folder'>[] {
  return p.routines.map((r) => ({
    name: r.name,
    notes: null,
    exercises: r.exercises.map((e) => ({ exercise_id: seedExerciseId(entrySlug(e)), notes: null, sets: plannedSetsFor(e) })),
  }));
}
