import { fireEvent, render, screen } from '@testing-library/react-native';

import { getWaist, listWaist, saveWaist } from '@/db/bodymeasurements';
import { saveWeighIn } from '@/db/bodyweight';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { toLocalDate } from '@/lib/dates';
import { SettingsProvider } from '@/state/SettingsContext';
import { UndoProvider } from '@/state/UndoContext';
import { createTestDb } from '@/test/nodeDb';

import WeightHistory from '../weight/index';

let mockDb: Db;

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));

async function show() {
  await render(
    <SettingsProvider>
      <UndoProvider>
        <WeightHistory />
      </UndoProvider>
    </SettingsProvider>,
  );
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  await saveSettings(mockDb, { unit: 'kg' });
});

describe('Weight screen › waist', () => {
  it('lists waist entries in cm with kg, separately from weigh-ins', async () => {
    await saveWaist(mockDb, toLocalDate(), 86, 'cm');
    await show();
    expect(await screen.findByText('86 cm')).toBeTruthy();
    expect(screen.getByText('No weigh-ins yet')).toBeTruthy();
  });

  it('adds a waist without a weigh-in', async () => {
    await show();
    await fireEvent.press(await screen.findByTestId('weight-add'));
    await fireEvent.press(screen.getByTestId('waist-add-enter'));
    await fireEvent.changeText(screen.getByLabelText(/^Waist on/), '85.5');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('85.5 cm')).toBeTruthy();
    expect((await getWaist(mockDb, toLocalDate()))!.waist_cm).toBe(85.5);
    expect(await mockDb.getAllAsync(`SELECT * FROM body_weights`)).toEqual([]);
  });

  it('adds a waist with the weight when editing a weigh-in, and refuses a nonsense one', async () => {
    await saveWeighIn(mockDb, toLocalDate(), 80, 80, 'kg');
    await show();
    await fireEvent.press(await screen.findByText('80 kg'));
    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.changeText(screen.getByLabelText(/Waist \(optional\)/), '5');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/Enter your waist in cm/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(/Waist \(optional\)/), '90');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('90 cm')).toBeTruthy();
    expect(await listWaist(mockDb)).toHaveLength(1);
  });

  it('emptying the prefilled waist when editing a weigh-in removes that day\'s waist', async () => {
    await saveWeighIn(mockDb, toLocalDate(), 80, 80, 'kg');
    await saveWaist(mockDb, toLocalDate(), 86, 'cm');
    await show();
    await fireEvent.press(await screen.findByText('80 kg'));
    await fireEvent.press(screen.getByText('Edit'));
    expect(screen.getByLabelText(/Waist \(optional\)/).props.value).toBe('86');
    await fireEvent.changeText(screen.getByLabelText(/Waist \(optional\)/), '');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/No waist entries yet/)).toBeTruthy();
    expect(await listWaist(mockDb)).toEqual([]);
  });

  it('deletes a waist entry', async () => {
    await saveWaist(mockDb, toLocalDate(), 86, 'cm');
    await show();
    await fireEvent.press(await screen.findByText('86 cm'));
    await fireEvent.press(screen.getByText('Delete'));
    expect(await screen.findByText(/No waist entries yet/)).toBeTruthy();
    expect(await listWaist(mockDb)).toEqual([]);
  });
});
