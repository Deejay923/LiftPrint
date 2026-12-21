/**
 * "Last on wide grip: 60 kg × 8" on the workout card, end to end: useSiblingHints (as the active
 * workout screen calls it) feeding the real ExerciseCard. Only for an exercise with no history of
 * its own, and for a custom only once it joined the movement.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ExerciseCard } from '@/components/ExerciseCard';
import { seedExerciseId } from '@/data/exercises';
import { createCustomExercise } from '@/db/exercises';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { addExercise, completeSet, finishWorkout, loadWorkout, startWorkout, updateSet, type PlannedSet, type WorkoutExerciseFull } from '@/db/workouts';
import { useSiblingHints } from '@/hooks/useSiblingHints';
import { MovementsProvider } from '@/state/MovementsContext';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

let mockDb: Db;
jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/lib/photos', () => ({ photoUri: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const plan: PlannedSet[] = [{ type: 'working', target_rep_min: 8, target_rep_max: 12, target_to_failure: false, target_rir: null, rest_after_s: 90 }];

/** One finished workout with a completed 60 kg × 8 set of the exercise. */
async function logSet(exerciseId: string, at: string) {
  const now = new Date(at);
  const w = await startWorkout(mockDb, { now });
  await addExercise(mockDb, w.id, exerciseId, plan, 'kg');
  const set = (await loadWorkout(mockDb, w.id))!.exercises[0].sets[0];
  await updateSet(mockDb, set.id, { weight_kg: 60, weight_input: 60, input_unit: 'kg', reps: 8 });
  await completeSet(mockDb, set.id, true, now);
  await finishWorkout(mockDb, w.id, new Date(now.getTime() + 30 * 60_000));
}

/** Today's workout in progress with just this exercise. */
async function activeEntry(exerciseId: string): Promise<WorkoutExerciseFull> {
  const w = await startWorkout(mockDb, { now: new Date('2026-03-10T10:00:00Z') });
  await addExercise(mockDb, w.id, exerciseId, plan, 'kg');
  return (await loadWorkout(mockDb, w.id))!.exercises[0];
}

const noop = () => {};
const noopAsync = async () => {};

function Card({ entry, hasOwnHistory = false, previous = [] }: { entry: WorkoutExerciseFull; hasOwnHistory?: boolean; previous?: Parameters<typeof ExerciseCard>[0]['previous'] }) {
  const hints = useSiblingHints([{ exercise: entry.exercise, hasOwnHistory }], 'kg');
  return (
    <ExerciseCard
      entry={entry}
      prs={new Map()}
      unit="kg"
      onUnitChange={noop}
      previous={previous}
      onPatch={noop}
      onToggle={noop}
      onLabelPress={noop}
      onAddSet={noopAsync}
      onRemoveSet={noopAsync}
      showSetTip={false}
      onMenu={noop}
      schemeName={null}
      onScheme={noop}
      siblingHint={hints[entry.exercise.id]}
      onSwitchWay={noop}
      onWarmups={noop}
      guided={false}
      plates={{ bar: { kg: 20, lb: 45 }, plates: { kg: [20, 10, 5, 2.5, 1.25], lb: [45, 25, 10, 5, 2.5] } }}
      caution={false}
      onDismissCaution={noop}
    />
  );
}

async function show(ui: ReactNode, withMovements = true) {
  await render(<SettingsProvider>{withMovements ? <MovementsProvider>{ui}</MovementsProvider> : ui}</SettingsProvider>);
  await screen.findAllByText(/./);
}

/** Lets the hint's database reads finish, so a missing hint means none, not not-yet. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 100)));

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
});

describe('sibling-grip hint on the workout card', () => {
  it('a never-done grip shows the last session of the same lift on another grip', async () => {
    await logSet(seedExerciseId('lat-pulldown'), '2026-03-08T10:00:00Z');
    const entry = await activeEntry(seedExerciseId('close-grip-lat-pulldown'));
    await show(<Card entry={entry} />);
    expect(await screen.findByTestId('sibling-hint')).toHaveTextContent('Last on wide grip: 60 kg × 8');
  });

  it('never for an exercise with history of its own', async () => {
    await logSet(seedExerciseId('lat-pulldown'), '2026-03-08T10:00:00Z');
    const entry = await activeEntry(seedExerciseId('close-grip-lat-pulldown'));
    await show(<Card entry={entry} hasOwnHistory />);
    await settle();
    expect(screen.queryByTestId('sibling-hint')).toBeNull();
  });

  it('nothing when no sibling has been done either', async () => {
    const entry = await activeEntry(seedExerciseId('close-grip-lat-pulldown'));
    await show(<Card entry={entry} />);
    await settle();
    expect(screen.queryByTestId('sibling-hint')).toBeNull();
  });

  it('a joined custom gets the hint from the built-in on another grip', async () => {
    await logSet(seedExerciseId('seated-cable-row'), '2026-03-08T10:00:00Z');
    const custom = await createCustomExercise(mockDb, {
      name: 'Neutral Seated Row',
      primary_muscle: 'upper_back',
      equipment: 'cable',
      log_type: 'weight_reps',
      load_type: 'total',
      is_compound: true,
      is_unilateral: false,
      way: { movementId: 'row', values: { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Neutral' } },
    });
    const entry = await activeEntry(custom.id);
    await show(<Card entry={entry} />);
    expect(await screen.findByTestId('sibling-hint')).toHaveTextContent('Last on close grip: 60 kg × 8');
    // Its way chip works too: it is a way of Row.
    expect(screen.getByTestId('way-chip')).toHaveTextContent('Cable · Seated · Neutral ▾');
    await fireEvent.press(screen.getByTestId('way-chip'));
    expect(await screen.findByTestId('way-chooser')).toBeOnTheScreen();
  });

  it("reads the sibling's sets by the sibling's own flags, not the card's", async () => {
    // A custom logged as plain weight on Bodyweight · Close; the card is Pull-Up (bodyweight reps),
    // whose flags would misread the 60 kg as "BW +60 kg".
    const custom = await createCustomExercise(mockDb, {
      name: 'Close Pull-Up Total',
      primary_muscle: 'lats',
      equipment: 'bodyweight',
      log_type: 'weight_reps',
      load_type: 'total',
      is_compound: true,
      is_unilateral: false,
      way: { movementId: 'vertical-pull', values: { equipment: 'Bodyweight', arms: 'Both arms', grip: 'Close' } },
    });
    await logSet(custom.id, '2026-03-08T10:00:00Z');
    const entry = await activeEntry(seedExerciseId('pull-up'));
    expect(entry.exercise.log_type).toBe('bodyweight_reps');
    await show(<Card entry={entry} />);
    expect(await screen.findByTestId('sibling-hint')).toHaveTextContent('Last on close grip: 60 kg × 8');
  });

  it('outside the provider (built-in movements only) a joined custom has no hint', async () => {
    await logSet(seedExerciseId('seated-cable-row'), '2026-03-08T10:00:00Z');
    const custom = await createCustomExercise(mockDb, {
      name: 'Neutral Seated Row',
      primary_muscle: 'upper_back',
      equipment: 'cable',
      log_type: 'weight_reps',
      load_type: 'total',
      is_compound: true,
      is_unilateral: false,
      way: { movementId: 'row', values: { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Neutral' } },
    });
    const entry = await activeEntry(custom.id);
    await show(<Card entry={entry} />, false);
    await settle();
    expect(screen.queryByTestId('sibling-hint')).toBeNull();
  });
});
