import { countsAsWork, effectiveLoadKg, setVolumeKg, totalReps, type LoadSet } from '../load';

const set = (p: Partial<LoadSet>): LoadSet => ({
  type: 'working',
  completed: 1,
  weight_kg: null,
  right_weight_kg: null,
  reps: null,
  reps_left: null,
  reps_right: null,
  bodyweight_kg: null,
  ...p,
});

describe('effective load', () => {
  it('uses the typed weight for total and per-hand loads', () => {
    expect(effectiveLoadKg(set({ weight_kg: 100 }), 'total')).toBe(100);
    expect(effectiveLoadKg(set({ weight_kg: 30 }), 'per_hand')).toBe(30);
  });

  it('adds body weight for weighted bodyweight moves; blank means nothing added', () => {
    expect(effectiveLoadKg(set({ bodyweight_kg: 80, weight_kg: 10 }), 'bodyweight_plus')).toBe(90);
    expect(effectiveLoadKg(set({ bodyweight_kg: 80 }), 'bodyweight_plus')).toBe(80);
  });

  it('subtracts assistance from body weight, never below zero', () => {
    expect(effectiveLoadKg(set({ bodyweight_kg: 80, weight_kg: 30 }), 'assisted')).toBe(50);
    expect(effectiveLoadKg(set({ bodyweight_kg: 80, weight_kg: 120 }), 'assisted')).toBe(0);
  });

  it('is unknown without a body weight', () => {
    expect(effectiveLoadKg(set({ weight_kg: 10 }), 'bodyweight_plus')).toBeNull();
  });

  it('uses the right-side weight when it differs, else the left', () => {
    expect(effectiveLoadKg(set({ weight_kg: 20, right_weight_kg: 17.5 }), 'total', 'right')).toBe(17.5);
    expect(effectiveLoadKg(set({ weight_kg: 20 }), 'total', 'right')).toBe(20);
  });
});

describe('volume', () => {
  it('is load × reps', () => {
    expect(setVolumeKg(set({ weight_kg: 100, reps: 5 }), 'total')).toBe(500);
  });

  it('counts both dumbbells of a pair', () => {
    expect(setVolumeKg(set({ weight_kg: 30, reps: 10 }), 'per_hand')).toBe(600);
  });

  it('adds up both sides of a per-side set', () => {
    expect(setVolumeKg(set({ weight_kg: 20, reps_left: 10, reps_right: 8 }), 'total')).toBe(360);
    expect(setVolumeKg(set({ weight_kg: 20, right_weight_kg: 15, reps_left: 10, reps_right: 10 }), 'total')).toBe(350);
    // Lunges with a dumbbell in each hand: per side, both dumbbells.
    expect(setVolumeKg(set({ weight_kg: 20, reps_left: 10, reps_right: 10 }), 'per_hand')).toBe(800);
  });

  it('ignores warm-ups and unfinished sets', () => {
    expect(setVolumeKg(set({ type: 'warmup', weight_kg: 60, reps: 10 }), 'total')).toBe(0);
    expect(setVolumeKg(set({ completed: 0, weight_kg: 60, reps: 10 }), 'total')).toBe(0);
    expect(countsAsWork(set({ type: 'drop' }))).toBe(true);
    expect(countsAsWork(set({ type: 'rest_pause' }))).toBe(true);
  });

  it('counts reps across sides', () => {
    expect(totalReps(set({ reps_left: 8, reps_right: 7 }))).toBe(15);
    expect(totalReps(set({ reps: 12 }))).toBe(12);
  });
});
