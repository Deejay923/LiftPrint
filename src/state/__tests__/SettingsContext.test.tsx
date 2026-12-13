import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { migrateDb } from '@/db/schema';
import { loadSettings, saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeDb';

import { SettingsProvider, useSettings } from '../SettingsContext';

// The provider reads the DB via expo-sqlite's hook; give it a real (Node) SQLite DB instead.
let mockDb: Db;
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));

function Probe() {
  const { settings, update } = useSettings();
  return (
    <>
      <Text>unit:{settings.unit}</Text>
      <Text>kcal:{settings.kcalGoal}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="switch" onPress={() => update({ unit: 'kg', kcalGoal: 3000 })} />
    </>
  );
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
});

describe('SettingsProvider', () => {
  it('loads saved settings before rendering children', async () => {
    await saveSettings(mockDb, { unit: 'kg', kcalGoal: 2750 });
    await render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    expect(await screen.findByText('unit:kg')).toBeOnTheScreen();
    expect(screen.getByText('kcal:2750')).toBeOnTheScreen();
  });

  it('updates the UI immediately and persists to the database', async () => {
    await render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    await screen.findByText('unit:lb');
    await fireEvent.press(screen.getByRole('button', { name: 'switch' }));
    expect(await screen.findByText('unit:kg')).toBeOnTheScreen();
    expect(screen.getByText('kcal:3000')).toBeOnTheScreen();
    const stored = await loadSettings(mockDb);
    expect(stored.unit).toBe('kg');
    expect(stored.kcalGoal).toBe(3000);
  });

  it('throws a clear error when used outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Probe />)).rejects.toThrow('useSettings must be used inside SettingsProvider');
  });
});
