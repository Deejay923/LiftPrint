import { fireEvent, render, screen } from '@testing-library/react-native';

import { seedExerciseId } from '@/data/exercises';
import { SET_TYPE_HELP, SET_TYPE_LABEL, SET_TYPES } from '@/db/types';

import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';

import { ActionSheet } from '../Sheet';
import { WayChip } from '../WayChip';

let mockDb: Db;
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
});

describe('ActionSheet details', () => {
  it('shows a definition under each set type and keeps the name as the label', async () => {
    const onPress = jest.fn();
    await render(
      <ActionSheet
        visible
        title="Set type"
        options={SET_TYPES.map((t) => ({ label: SET_TYPE_LABEL[t], detail: SET_TYPE_HELP[t], onPress }))}
        onClose={jest.fn()}
      />,
    );
    for (const t of SET_TYPES) expect(screen.getByText(SET_TYPE_HELP[t])).toBeOnTheScreen();
    const warm = screen.getByRole('button', { name: 'Warm-up' });
    expect(warm.props.accessibilityHint).toBe(SET_TYPE_HELP.warmup);
    await fireEvent.press(warm);
    expect(onPress).toHaveBeenCalled();
  });

  it('every set type has a definition that names its label letter', () => {
    expect(SET_TYPE_HELP.warmup).toContain('(W)');
    expect(SET_TYPE_HELP.drop).toContain('(D)');
    expect(SET_TYPE_HELP.rest_pause).toContain('(RP)');
    expect(SET_TYPE_HELP.rest_pause).toContain('(M)');
  });
});

describe('WayChip', () => {
  it('shows the current way, opens the chooser on it and switches with the chips', async () => {
    const onChange = jest.fn();
    await render(
      <SettingsProvider>
        <WayChip exerciseId={seedExerciseId('barbell-bench-press')} onChange={onChange} />
      </SettingsProvider>,
    );
    await fireEvent.press(screen.getByTestId('way-chip'));
    expect(await screen.findByTestId('way-chooser')).toBeOnTheScreen();
    // Same way chosen: the button closes without a change.
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('way-chip'));
    await fireEvent.press(await screen.findByTestId('way-chip-equipment-smith-machine'));
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(onChange).toHaveBeenCalledWith(seedExerciseId('smith-bench-press'));
  });

  it('renders nothing for exercises outside a movement, or in a one-way movement', async () => {
    await render(<WayChip exerciseId="custom-1" onChange={jest.fn()} />);
    expect(screen.queryByTestId('way-chip')).toBeNull();
    await render(<WayChip exerciseId={seedExerciseId('front-squat')} onChange={jest.fn()} />);
    expect(screen.queryByTestId('way-chip')).toBeNull();
  });
});
