import { convertReps } from '../ActiveWorkoutContext';

const set = (reps: number | null, left: number | null = null, right: number | null = null) => ({
  reps,
  reps_left: left,
  reps_right: right,
});

describe('convertReps (switching per-side logging on or off)', () => {
  it('turns combined reps into the same reps on each side', () => {
    expect(convertReps(set(10), true)).toEqual({ reps_left: 10, reps_right: 10, reps: null });
  });

  it('turns per-side reps into one count (the better side) and clears the sides', () => {
    expect(convertReps(set(null, 8, 7), false)).toEqual({ reps: 8, reps_left: null, reps_right: null });
  });

  it('clears per-side reps when switching to together, so they stop overriding', () => {
    expect(convertReps(set(12, 8, 8), false)).toEqual({ reps: 8, reps_left: null, reps_right: null });
  });

  it('leaves sets already in the target mode alone', () => {
    expect(convertReps(set(10), false)).toBeNull();
    expect(convertReps(set(null, 8, 8), true)).toBeNull();
  });
});
