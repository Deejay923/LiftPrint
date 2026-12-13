import { fireEvent, render, screen } from '@testing-library/react-native';

import { seedExerciseId } from '@/data/exercises';
import { SET_TYPE_HELP, SET_TYPE_LABEL, SET_TYPES } from '@/db/types';

import { EquipmentChip } from '../EquipmentChip';
import { ActionSheet } from '../Sheet';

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

describe('EquipmentChip', () => {
  it('shows the current equipment and switches to another', async () => {
    const onChange = jest.fn();
    await render(<EquipmentChip exerciseId={seedExerciseId('barbell-bench-press')} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: /Equipment: Barbell/ }));
    expect(screen.getByText('Bench press: equipment')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Barbell' }));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /Equipment: Barbell/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Smith machine' }));
    expect(onChange).toHaveBeenCalledWith(seedExerciseId('smith-bench-press'));
  });

  it('renders nothing for exercises without alternatives', async () => {
    await render(<EquipmentChip exerciseId="custom-1" onChange={jest.fn()} />);
    expect(screen.queryByTestId('equipment-chip')).toBeNull();
  });
});
