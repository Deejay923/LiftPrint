import type { WorkoutFull } from '@/db/workouts';
import { countsAsWork, setVolumeKg } from '@/lib/load';

export interface WorkoutTotals {
  /** Completed sets that aren't warm-ups (the rule History and Finish use). */
  setCount: number;
  volumeKg: number;
  /** Seconds from start to end; null while still going. */
  durationS: number | null;
}

export function workoutTotals(full: WorkoutFull): WorkoutTotals {
  const { workout, exercises } = full;
  return {
    setCount: exercises.reduce((n, e) => n + e.sets.filter(countsAsWork).length, 0),
    volumeKg: exercises.reduce((sum, e) => sum + e.sets.reduce((v, s) => v + setVolumeKg(s, e.exercise.load_type), 0), 0),
    durationS:
      workout.ended_at != null
        ? Math.max(0, (new Date(workout.ended_at).getTime() - new Date(workout.started_at).getTime()) / 1000)
        : null,
  };
}
