import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import type { SchemeSet } from '@/lib/schemes';

import { PlanEditor } from '../PlanEditor';

const set = (over: Partial<SchemeSet> = {}): SchemeSet => ({ type: 'working', rep_min: null, rep_max: null, to_failure: false, rest_after_s: 60, ...over });
const sets = [set({ target_duration_s: 45 })];

let latest: SchemeSet[] = [];
function Editor({ start, reps }: { start: SchemeSet[]; reps?: boolean }) {
  const [value, setValue] = useState(start);
  return (
    <PlanEditor
      sets={value}
      reps={reps}
      onChange={(next) => {
        latest = next;
        setValue(next);
      }}
    />
  );
}

/** Types digits into a time field one key at a time, as the number pad does. */
async function typeTime(label: string, index: number, digits: string) {
  const field = () => screen.getAllByLabelText(label)[index];
  await fireEvent(field(), 'focus');
  for (const d of digits) await fireEvent.changeText(field(), `${field().props.value}${d}`);
  await fireEvent(field(), 'blur');
}

describe('PlanEditor for timed exercises', () => {
  it('has a Target column, and "+ Add set" copies the target', async () => {
    const onChange = jest.fn();
    await render(<PlanEditor sets={sets} onChange={onChange} reps={false} />);
    expect(screen.getByText('Target')).toBeTruthy();
    expect(screen.getByLabelText('Target time').props.value).toBe('0:45');
    await fireEvent.press(screen.getByTestId('routine-add-set'));
    expect(onChange).toHaveBeenCalledWith([sets[0], sets[0]]);
  });

  it('has none for counted exercises', async () => {
    await render(<PlanEditor sets={sets} onChange={jest.fn()} />);
    expect(screen.queryByText('Target')).toBeNull();
  });
});

describe('PlanEditor changes carry down', () => {
  it('fills blank targets from set 1', async () => {
    await render(<Editor start={[set(), set(), set()]} reps={false} />);
    await typeTime('Target time', 0, '100');
    expect(latest.map((s) => s.target_duration_s)).toEqual([60, 60, 60]);
  });

  it('does not pick up a set that only matches halfway through typing', async () => {
    await render(<Editor start={[set(), set(), set({ rest_after_s: 30 })]} reps={false} />);
    await typeTime('Rest', 0, '300');
    expect(latest.map((s) => s.rest_after_s)).toEqual([180, 180, 30]);
  });

  it('carries typed reps down, but not the failure toggle', async () => {
    const work = set({ rep_min: 5, rep_max: 8 });
    await render(<Editor start={[work, work]} />);
    await fireEvent.changeText(screen.getAllByLabelText('Min reps')[0], '6');
    await fireEvent.press(screen.getAllByLabelText('To failure')[0]);
    expect(latest.map((s) => [s.rep_min, s.to_failure])).toEqual([[6, true], [6, false]]);
  });
});
