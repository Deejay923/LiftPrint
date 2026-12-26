/**
 * Custom exercises joining a movement, on screen (movement axes pass 3): the picker's New form,
 * the custom exercise's page (join / change / leave), and the library chooser's Open button.
 * Rendered inside MovementsProvider, as the app is, so a join shows up everywhere at once.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { seedExerciseId } from '@/data/exercises';
import { createCustomExercise, getExercise } from '@/db/exercises';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { customWay } from '@/lib/movementView';
import { MovementsProvider } from '@/state/MovementsContext';
import { pickerResult } from '@/state/pickerResult';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import ExercisePage from '../exercise/[id]';
import ExerciseLibrary from '../exercise/library';
import ExercisePicker from '../exercise/picker';

let mockDb: Db;
let mockParams: Record<string, string> = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/state/ActiveWorkoutContext', () => ({
  NoActiveWorkoutError: class extends Error {},
  useActiveWorkout: () => ({ full: null, reload: jest.fn(), setPerSide: jest.fn(), addExercises: jest.fn(), replaceExercise: jest.fn() }),
}));
jest.mock('@/lib/photos', () => ({ photoUri: () => null, pickPhoto: jest.fn(), deletePhoto: jest.fn(), PhotoPermissionError: class extends Error {} }));
jest.mock('@/components/ExerciseAnimation', () => ({ ExerciseAnimation: () => null }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, []),
}));

const SEATED = seedExerciseId('seated-cable-row');
const WIDE = seedExerciseId('wide-grip-seated-row');
const KNEELING = { movementId: 'row', values: { equipment: 'Cable', style: 'Kneeling' } };
/** As the form saves it: the plain values of the other axes are stored too. */
const KNEELING_SAVED = { movementId: 'row', values: { equipment: 'Cable', style: 'Kneeling', arms: 'Both arms' } };

const newCustom = (name: string, way: typeof KNEELING | null) =>
  createCustomExercise(mockDb, { name, primary_muscle: 'upper_back', equipment: 'cable', log_type: 'weight_reps', load_type: 'total', is_compound: true, is_unilateral: false, way });

async function show(ui: ReactNode) {
  await render(
    <SettingsProvider>
      <MovementsProvider>
        {ui}
        <DialogHost />
      </MovementsProvider>
    </SettingsProvider>,
  );
}

const idByName = async (name: string) => (await mockDb.getFirstAsync<{ id: string }>(`SELECT id FROM exercises WHERE name = ?`, name))!.id;

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  mockParams = {};
  jest.clearAllMocks();
  pickerResult.take('routine');
});
afterEach(() => act(() => resetDialogs()));

describe('picker: the New form joins a movement', () => {
  async function openForm() {
    mockParams = { for: 'routine' };
    await show(<ExercisePicker />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.press(screen.getByLabelText('Create custom exercise'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Kneeling Cable Row');
    await fireEvent.press(screen.getByTestId('join-movement'));
    await fireEvent.press(screen.getByTestId('join-movement-row'));
    expect(screen.getByTestId('join-title')).toHaveTextContent('Row · Bent-over');
    await fireEvent.press(screen.getByTestId('join-chip-equipment-cable'));
  }

  it('a typed style joins Row: the new exercise sits in the "cable row" scoped row and is selected', async () => {
    await openForm();
    await fireEvent.press(screen.getByTestId('join-other-style'));
    await fireEvent.changeText(screen.getByTestId('join-other-input-style'), '  kneeling ');
    expect(screen.getByTestId('join-title')).toHaveTextContent('Row · Cable · kneeling');
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(screen.queryByTestId('join-editor')).toBeNull());
    const id = await idByName('Kneeling Cable Row');
    expect(customWay((await getExercise(mockDb, id))!)).toEqual({ movementId: 'row', values: { equipment: 'Cable', style: 'kneeling', arms: 'Both arms' } });
    expect(screen.getByTestId('add-selected')).toHaveTextContent('Add 1 exercise');

    await fireEvent.changeText(screen.getByTestId('exercise-search'), 'cable row');
    expect(await screen.findByText('Row · Cable · 4 ways')).toBeOnTheScreen();
    expect(screen.queryByText('Kneeling Cable Row')).toBeNull();

    await fireEvent.press(screen.getByTestId('add-selected'));
    expect(pickerResult.take('routine')).toEqual({ ids: [id], replace: undefined });
  });

  it('a combination that is already a built-in is refused inline, with a button that adds the built-in instead', async () => {
    await openForm();
    await fireEvent.press(screen.getByTestId('join-chip-style-seated'));
    await fireEvent.press(screen.getByTestId('join-chip-grip-close'));
    await fireEvent.press(screen.getByText('Save'));

    expect(await screen.findByTestId('join-error')).toHaveTextContent(/^That's Seated Row \(Cable\), already in the list\./);
    expect(await mockDb.getFirstAsync(`SELECT id FROM exercises WHERE name = 'Kneeling Cable Row'`)).toBeNull();
    await fireEvent.press(screen.getByTestId('join-use-existing'));
    await waitFor(() => expect(screen.queryByTestId('join-editor')).toBeNull());
    await fireEvent.press(screen.getByTestId('add-selected'));
    expect(pickerResult.take('routine')).toEqual({ ids: [SEATED], replace: undefined });
  });

  it('"Other…" left blank is caught before saving', async () => {
    await openForm();
    await fireEvent.press(screen.getByTestId('join-other-style'));
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByTestId('join-error')).toHaveTextContent('Type the style, or pick one of the choices.');
    expect(await mockDb.getFirstAsync(`SELECT id FROM exercises WHERE name = 'Kneeling Cable Row'`)).toBeNull();
  });

  it('without a movement it is a plain custom, as before', async () => {
    mockParams = { for: 'routine' };
    await show(<ExercisePicker />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.press(screen.getByLabelText('Create custom exercise'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Banded Row');
    await fireEvent.press(screen.getByText('Save'));
    await waitFor(async () => expect(await mockDb.getFirstAsync(`SELECT movement_id FROM exercises WHERE name = 'Banded Row'`)).toEqual({ movement_id: null }));
  });

  it('joining a One-arm way sets One side at a time and infers shared equipment unless the user already changed them', async () => {
    mockParams = { for: 'routine' };
    await show(<ExercisePicker />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.press(screen.getByLabelText('Create custom exercise'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Single-Arm Rope Pushdown');
    await fireEvent.press(screen.getByTestId('join-movement'));
    await fireEvent.press(screen.getByTestId('join-movement-triceps-pushdown'));
    await fireEvent.press(screen.getByTestId('join-chip-handle-rope'));
    await fireEvent.press(screen.getByTestId('join-chip-arms-one-arm'));
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(screen.queryByTestId('join-editor')).toBeNull());
    const id = await idByName('Single-Arm Rope Pushdown');
    expect(await getExercise(mockDb, id)).toMatchObject({
      equipment: 'cable',
      load_type: 'total',
      is_unilateral: 1,
    });
  });

  it('joining a way does not overwrite equipment or One side at a time once the user chose them', async () => {
    mockParams = { for: 'routine' };
    await show(<ExercisePicker />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.press(screen.getByLabelText('Create custom exercise'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Two-Hand Rope Pushdown');
    await fireEvent.press(screen.getByText('Machine'));
    await fireEvent.press(screen.getByLabelText('One side at a time'));
    await fireEvent.press(screen.getByLabelText('One side at a time'));
    await fireEvent.press(screen.getByTestId('join-movement'));
    await fireEvent.press(screen.getByTestId('join-movement-triceps-pushdown'));
    await fireEvent.press(screen.getByTestId('join-chip-handle-rope'));
    await fireEvent.press(screen.getByTestId('join-chip-arms-one-arm'));
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(screen.queryByTestId('join-editor')).toBeNull());
    const id = await idByName('Two-Hand Rope Pushdown');
    expect(await getExercise(mockDb, id)).toMatchObject({
      equipment: 'machine',
      is_unilateral: 0,
    });
  });

  it('joining an Assisted way sets load_type to assisted, and removing a join resets untouched inferred defaults', async () => {
    mockParams = { for: 'routine' };
    await show(<ExercisePicker />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.press(screen.getByLabelText('Create custom exercise'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Assisted Chin-Up');
    await fireEvent.press(screen.getByTestId('join-movement'));
    await fireEvent.press(screen.getByTestId('join-movement-vertical-pull'));
    await fireEvent.press(screen.getByTestId('join-chip-equipment-assisted'));
    await fireEvent.press(screen.getByTestId('join-chip-grip-underhand'));
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(screen.queryByTestId('join-editor')).toBeNull());
    const assistedId = await idByName('Assisted Chin-Up');
    expect(await getExercise(mockDb, assistedId)).toMatchObject({
      equipment: 'machine',
      load_type: 'assisted',
      is_unilateral: 0,
    });

    await fireEvent.press(screen.getByLabelText('Create custom exercise'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Plain Custom Reset');
    await fireEvent.press(screen.getByTestId('join-movement'));
    await fireEvent.press(screen.getByTestId('join-movement-triceps-pushdown'));
    await fireEvent.press(screen.getByTestId('join-chip-arms-one-arm'));
    await fireEvent.press(screen.getByTestId('join-remove'));
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(screen.queryByTestId('join-editor')).toBeNull());
    const resetId = await idByName('Plain Custom Reset');
    expect(await getExercise(mockDb, resetId)).toMatchObject({
      equipment: 'barbell',
      load_type: 'total',
      is_unilateral: 0,
      movement_id: null,
    });
  });
});

describe('exercise page: a custom joins, changes and leaves', () => {
  it('joins Row, shows the way chip, refuses a duplicate change, then leaves', async () => {
    const ex = await newCustom('Kneeling Cable Row', null);
    mockParams = { id: ex.id };
    await show(<ExercisePage />);
    expect(await screen.findByTestId('movement-card-text')).toHaveTextContent(/^Not part of a movement\./);
    expect(screen.queryByTestId('way-chip')).toBeNull();

    await fireEvent.press(screen.getByTestId('movement-card-change'));
    await fireEvent.press(screen.getByTestId('join-movement'));
    await fireEvent.press(screen.getByTestId('join-movement-row'));
    await fireEvent.press(screen.getByTestId('join-chip-equipment-cable'));
    await fireEvent.press(screen.getByTestId('join-other-style'));
    await fireEvent.changeText(screen.getByTestId('join-other-input-style'), 'Kneeling');
    await fireEvent.press(screen.getByTestId('join-save'));

    await waitFor(() => expect(screen.getByTestId('movement-card-text')).toHaveTextContent('Row · Cable · Kneeling'));
    expect(customWay((await getExercise(mockDb, ex.id))!)).toEqual(KNEELING_SAVED);
    // It is a way of Row now, so the chip to switch ways shows.
    expect(screen.getByTestId('way-chip')).toHaveTextContent('Cable · Kneeling ▾');

    // Change it to the seated cable row's combination: refused, nothing saved.
    await fireEvent.press(screen.getByTestId('movement-card-change'));
    expect(screen.getByTestId('join-title')).toHaveTextContent('Row · Cable · Kneeling');
    await fireEvent.press(screen.getByTestId('join-chip-style-seated'));
    await fireEvent.press(screen.getByTestId('join-chip-grip-close'));
    await fireEvent.press(screen.getByTestId('join-save'));
    expect(await screen.findByTestId('join-error')).toHaveTextContent(/^That's Seated Row \(Cable\), already in the list\./);
    expect(customWay((await getExercise(mockDb, ex.id))!)).toEqual(KNEELING_SAVED);
    await fireEvent.press(screen.getByText('Cancel'));

    await fireEvent.press(screen.getByTestId('movement-card-leave'));
    expect(await screen.findByTestId('dialog-title')).toHaveTextContent('Take it out of Row?');
    await fireEvent.press(screen.getByTestId('dialog-destructive'));
    await waitFor(() => expect(screen.getByTestId('movement-card-text')).toHaveTextContent(/^Not part of a movement\./));
    expect(await getExercise(mockDb, ex.id)).toMatchObject({ movement_id: null, axis_values: null });
    expect(screen.queryByTestId('way-chip')).toBeNull();
  });

  it('Remove then Save in the editor takes it out (Save is only off with nothing to save)', async () => {
    const ex = await newCustom('Kneeling Cable Row', KNEELING);
    mockParams = { id: ex.id };
    await show(<ExercisePage />);
    expect(await screen.findByTestId('movement-card-text')).toHaveTextContent('Row · Cable · Kneeling');
    await fireEvent.press(screen.getByTestId('movement-card-change'));
    await fireEvent.press(screen.getByTestId('join-remove'));
    expect(screen.getByTestId('join-save')).not.toBeDisabled();
    await fireEvent.press(screen.getByTestId('join-save'));
    await waitFor(() => expect(screen.getByTestId('movement-card-text')).toHaveTextContent(/^Not part of a movement\./));
    expect(await getExercise(mockDb, ex.id)).toMatchObject({ movement_id: null, axis_values: null });

    // Unjoined, the editor has nothing to save until a movement is picked.
    await fireEvent.press(screen.getByTestId('movement-card-change'));
    expect(screen.getByTestId('join-save')).toBeDisabled();
  });

  it('a built-in shows none of it', async () => {
    mockParams = { id: SEATED };
    await show(<ExercisePage />);
    await screen.findByTestId('exercise-title');
    expect(screen.queryByTestId('movement-card')).toBeNull();
    expect(screen.getByTestId('way-chip')).toBeOnTheScreen();
  });
});

describe('library: the chooser Open button', () => {
  it('opens the chosen built-in way', async () => {
    await show(<ExerciseLibrary />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.changeText(screen.getByTestId('exercise-search'), 'cable row');
    await fireEvent.press(screen.getByTestId('movement-row'));
    await fireEvent.press(await screen.findByTestId('way-chip-grip-wide'));
    expect(screen.getByTestId('way-chooser-action')).toHaveTextContent('Open');
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: WIDE } });
  });

  it('a joined custom is a chip in the chooser and opens', async () => {
    const ex = await newCustom('Kneeling Cable Row', KNEELING);
    await show(<ExerciseLibrary />);
    await screen.findAllByTestId('movement-row');
    await fireEvent.changeText(screen.getByTestId('exercise-search'), 'cable row');
    expect(await screen.findByText('Row · Cable · 4 ways')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('movement-row'));
    await fireEvent.press(await screen.findByTestId('way-chip-style-kneeling'));
    await waitFor(() => expect(screen.getByTestId('way-chooser-name')).toHaveTextContent('Kneeling Cable Row'));
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: ex.id } });
  });
});
