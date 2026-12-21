import { fireEvent, render, screen } from '@testing-library/react-native';

import type { ExerciseRow } from '@/db/exercises';
import type { SetRow as SetData } from '@/db/workouts';
import { toKg } from '@/lib/units';

import { SetRow } from '../SetRow';

const exercise = (p: Partial<ExerciseRow> = {}): ExerciseRow => ({
  id: 'seed:barbell-bench-press',
  name: 'Bench Press (Barbell)',
  primary_muscle: 'chest',
  secondary_muscles: '[]',
  equipment: 'barbell',
  log_type: 'weight_reps',
  steps: '[]',
  cues: '[]',
  mistakes: '[]',
  is_custom: 0,
  archived: 0,
  is_compound: 1,
  load_type: 'total',
  is_unilateral: 0,
  compound_override: null,
  unilateral_override: null,
  setup_note: null,
  weaker_side: null,
  default_scheme_id: null,
  photo_uri: null,
  track_mode: null,
  movement_id: null,
  axis_values: null,
  ...p,
});

const set = (p: Partial<SetData> = {}): SetData => ({
  id: 's1',
  workout_exercise_id: 'we',
  position: 0,
  type: 'working',
  weight_kg: null,
  weight_input: null,
  input_unit: null,
  right_weight_kg: null,
  right_weight_input: null,
  reps: null,
  reps_left: null,
  reps_right: null,
  bodyweight_kg: null,
  duration_s: null,
  distance_m: null,
  incline_pct: null,
  speed_kmh: null,
  resistance: null,
  target_rep_min: 8,
  target_rep_max: 12,
  target_to_failure: 0,
  target_rir: null,
  rest_after_s: 120,
  completed: 0,
  completed_at: null,
  hit_failure: null,
  rpe: null,
  target_duration_s: null,
  ...p,
});

async function renderRow(props: Partial<Parameters<typeof SetRow>[0]> = {}) {
  const handlers = { onPatch: jest.fn(), onToggle: jest.fn(), onLabelPress: jest.fn() };
  const utils = await render(
    <SetRow label="1" set={set()} exercise={exercise()} unit="lb" {...handlers} {...props} />,
  );
  return { ...utils, ...handlers };
}

describe('SetRow', () => {
  it('shows weight and reps, with the rep target as a hint', async () => {
    await renderRow();
    expect(screen.getByLabelText('Weight (lb)')).toBeTruthy();
    expect(screen.getByLabelText('Reps').props.placeholder).toBe('8–12');
  });

  it('stores typed weight in kg and exactly as typed', async () => {
    const { onPatch } = await renderRow();
    await fireEvent.changeText(screen.getByLabelText('Weight (lb)'), '225');
    expect(onPatch).toHaveBeenCalledWith('s1', { weight_kg: toKg(225, 'lb'), weight_input: 225, input_unit: 'lb' });
  });

  it('keeps a half-typed decimal on screen', async () => {
    const { rerender, onPatch } = await renderRow();
    await fireEvent.changeText(screen.getByLabelText('Weight (lb)'), '102.');
    const patched = onPatch.mock.calls[0][1];
    await rerender(<SetRow label="1" set={set(patched)} exercise={exercise()} unit="lb" onPatch={onPatch} onToggle={jest.fn()} onLabelPress={jest.fn()} />);
    expect(screen.getByLabelText('Weight (lb)').props.value).toBe('102.');
  });

  it('copies last time’s set when the previous column is tapped', async () => {
    const prev = set({ id: 'p', weight_kg: toKg(185, 'lb'), weight_input: 185, input_unit: 'lb', reps: 9, completed: 1 });
    const { onPatch } = await renderRow({ previous: prev });
    await fireEvent.press(screen.getByLabelText('Copy last time: 185 × 9'));
    expect(onPatch).toHaveBeenCalledWith('s1', expect.objectContaining({ weight_input: 185, reps: 9 }));
  });

  it('ticks the set off', async () => {
    const { onToggle } = await renderRow();
    await fireEvent.press(screen.getByLabelText('Set 1 done'));
    expect(onToggle).toHaveBeenCalledWith('s1');
  });

  it('logs left and right reps for one-side exercises', async () => {
    const { onPatch } = await renderRow({ exercise: exercise({ is_unilateral: 1 }) });
    expect(screen.queryByLabelText('Reps')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Left reps'), '10');
    await fireEvent.changeText(screen.getByLabelText('Right reps'), '9');
    expect(onPatch).toHaveBeenCalledWith('s1', { reps_left: 10 });
    expect(onPatch).toHaveBeenCalledWith('s1', { reps_right: 9 });
  });

  it('takes half reps and nothing finer', async () => {
    const { onPatch } = await renderRow();
    await fireEvent.changeText(screen.getByLabelText('Reps'), '7.5');
    expect(onPatch).toHaveBeenLastCalledWith('s1', { reps: 7.5 });
    await fireEvent.changeText(screen.getByLabelText('Reps'), '7.3');
    expect(onPatch).toHaveBeenCalledTimes(1);
  });

  it('marks failure in one tap', async () => {
    const { onPatch } = await renderRow();
    await fireEvent.press(screen.getByLabelText('Set 1 went to failure'));
    expect(onPatch).toHaveBeenCalledWith('s1', { hit_failure: 1 });
  });

  it('shows the right-side weight only when it differs', async () => {
    await renderRow({ exercise: exercise({ is_unilateral: 1 }), set: set({ weight_kg: 20, right_weight_kg: 15, right_weight_input: 15, input_unit: 'kg' }), unit: 'kg' });
    expect(screen.getByLabelText('Right side weight (kg)').props.value).toBe('15');
  });

  it('labels added weight for bodyweight moves and assistance for assisted ones', async () => {
    await renderRow({ exercise: exercise({ log_type: 'bodyweight_reps', load_type: 'bodyweight_plus' }) });
    expect(screen.getByLabelText('Weight (+lb)')).toBeTruthy();
    await screen.unmount();
    await renderRow({ exercise: exercise({ load_type: 'assisted' }) });
    expect(screen.getByLabelText('Weight (assist lb)')).toBeTruthy();
  });

  it('logs time for timed exercises', async () => {
    const { onPatch } = await renderRow({ exercise: exercise({ log_type: 'duration' }) });
    await fireEvent.changeText(screen.getByLabelText('Time'), '1:30');
    expect(onPatch).toHaveBeenCalledWith('s1', { duration_s: 90 });
  });

  it('logs distance in miles for lb users', async () => {
    const { onPatch } = await renderRow({ exercise: exercise({ log_type: 'distance_duration' }) });
    await fireEvent.changeText(screen.getByLabelText('Distance (mi)'), '2');
    expect(onPatch).toHaveBeenCalledWith('s1', { distance_m: 2 * 1609.344 });
  });

  it('shows only the machine settings a cardio machine has, speed in mph for lb users', async () => {
    const treadmill = exercise({ id: 'seed:incline-walk', log_type: 'distance_duration', equipment: 'cardio_machine' });
    const { onPatch } = await renderRow({ exercise: treadmill, previous: set({ incline_pct: 12, speed_kmh: 4.828032 }) });
    expect(screen.getByTestId('machine-settings')).toBeTruthy();
    expect(screen.getByLabelText('Incline (%)').props.placeholder).toBe('12%');
    expect(screen.getByLabelText('Speed (mph)').props.placeholder).toBe('3');
    expect(screen.queryByLabelText('Level')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Speed (mph)'), '3.5');
    expect(onPatch).toHaveBeenCalledWith('s1', { speed_kmh: expect.closeTo(5.6327, 3) });
  });

  it('asks a rower for its damper and outdoor runs for nothing extra', async () => {
    await renderRow({ exercise: exercise({ id: 'seed:rowing-machine', log_type: 'distance_duration' }) });
    expect(screen.getByLabelText('Damper')).toBeTruthy();
  });

  it('has no settings row for outdoor cardio', async () => {
    await renderRow({ exercise: exercise({ id: 'seed:outdoor-run', log_type: 'distance_duration' }) });
    expect(screen.queryByTestId('machine-settings')).toBeNull();
  });

  it('shows steppers for the focused field', async () => {
    const { onPatch } = await renderRow({ set: set({ weight_kg: toKg(100, 'lb'), weight_input: 100, input_unit: 'lb' }) });
    await fireEvent(screen.getByLabelText('Weight (lb)'), 'focus');
    await fireEvent.press(screen.getByLabelText('+5'));
    expect(onPatch).toHaveBeenCalledWith('s1', expect.objectContaining({ weight_input: 105 }));
  });

  it('opens the set menu from the label chip', async () => {
    const { onLabelPress } = await renderRow();
    const chip = screen.getByLabelText('Set 1 options');
    expect(chip.props.accessibilityHint).toBe('Change the set type or delete the set');
    await fireEvent.press(chip);
    expect(onLabelPress).toHaveBeenCalledWith('s1');
  });

  it('shows plates per side while a barbell weight is focused', async () => {
    const w = set({ weight_kg: toKg(225, 'lb'), weight_input: 225, input_unit: 'lb' });
    await renderRow({ set: w, plates: { bar: 45, plates: [45, 35, 25, 10, 5, 2.5] } });
    expect(screen.queryByTestId('plate-calc')).toBeNull();
    await fireEvent(screen.getByLabelText('Weight (lb)'), 'focus');
    expect(screen.getByTestId('plate-calc')).toHaveTextContent('2×45 per side');
  });

  it('has no plate readout without a bar setup', async () => {
    await renderRow({ set: set({ weight_kg: toKg(225, 'lb'), weight_input: 225, input_unit: 'lb' }) });
    await fireEvent(screen.getByLabelText('Weight (lb)'), 'focus');
    expect(screen.queryByTestId('plate-calc')).toBeNull();
  });
});

describe('target time and failure mark', () => {
  it('shows the target time as the Time hint', async () => {
    await renderRow({ exercise: exercise({ log_type: 'duration' }), set: set({ target_duration_s: 60 }) });
    expect(screen.getByLabelText('Time').props.placeholder).toBe('1:00');
  });

  it('marks a set that went to failure', async () => {
    const { rerender } = await renderRow();
    expect(screen.queryByTestId('failure-mark')).toBeNull();
    await rerender(<SetRow label="1" set={set({ hit_failure: 1 })} exercise={exercise()} unit="lb" onPatch={jest.fn()} onToggle={jest.fn()} onLabelPress={jest.fn()} />);
    expect(screen.getByTestId('failure-mark', { includeHiddenElements: true })).toBeTruthy();
  });
});
