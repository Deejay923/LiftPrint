import { fireEvent, render, screen } from '@testing-library/react-native';

import type { WeeklyScoreData } from '@/db/weeklyScore';

import { WeighInCard } from '../WeighInCard';
import { WeeklyScoreCard } from '../WeeklyScoreCard';
import { WeeklyScoresSection } from '../WeeklyScoresSection';

const row = (r: string, count: number, target: number) => ({ row: r, count, target, hit: count >= target });

function data(over: Partial<WeeklyScoreData> = {}): WeeklyScoreData {
  const rows = [row('kcal', 4, 4), row('protein', 2, 4), row('logging', 5, 5), row('workouts', 1, 3), row('weighIns', 0, 2)];
  return {
    weeks: [
      { weekKey: '2026-12-14', rows: rows as never, hitCount: 2, total: 5 },
      { weekKey: '2026-12-07', rows: rows as never, hitCount: 4, total: 5 },
    ],
    bestWeek: '2026-12-07',
    targets: { kcal: 4, protein: 4, logging: 5, workouts: 3, weighIns: 2 },
    programFolder: null,
    direction: 'On track',
    ...over,
  };
}

describe('WeeklyScoreCard', () => {
  it('is one line: the score and a dot per row, filled when hit', async () => {
    await render(<WeeklyScoreCard data={data()} />);
    expect(screen.getByTestId('week-score-total')).toHaveTextContent('2 of 5');
    expect(screen.getByTestId('week-dot-kcal-hit')).toBeTruthy();
    expect(screen.getByTestId('week-dot-weighins')).toBeTruthy();
    expect(screen.queryByTestId('week-count-kcal')).toBeNull(); // the rows are on Progress
    expect(screen.getByLabelText(/This week, 2 of 5 goals hit: Calories done, Protein 2 of 4/)).toBeTruthy();
  });

  it('shrinks the "of N" and drops the dot when a row is off', async () => {
    const w = data();
    w.weeks[0] = { ...w.weeks[0], rows: w.weeks[0].rows.slice(0, 4), total: 4, hitCount: 2 };
    await render(<WeeklyScoreCard data={w} />);
    expect(screen.getByTestId('week-score-total')).toHaveTextContent('2 of 4');
    expect(screen.queryByTestId('week-dot-weighins')).toBeNull();
  });
});

describe('WeeklyScoresSection', () => {
  it('lists the weeks, marks the best one and opens a week', async () => {
    await render(<WeeklyScoresSection data={data()} />);
    expect(screen.getByTestId('week-2026-12-14')).toBeTruthy();
    expect(screen.getByTestId('week-current')).toBeTruthy();
    expect(screen.getByTestId('week-best')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('week-2026-12-07'));
    expect(screen.getByTestId('week-sheet')).toBeTruthy();
    expect(screen.getByTestId('week-count-protein')).toHaveTextContent('2/4');
  });

  it('opens the "how it is counted" sheet', async () => {
    await render(<WeeklyScoresSection data={data()} />);
    expect(screen.queryByTestId('week-info-sheet')).toBeNull();
    await fireEvent.press(screen.getByTestId('week-info'));
    expect(screen.getByTestId('week-info-sheet')).toBeTruthy();
    expect(screen.getByText(/Today's food is counted once the day is over/)).toBeTruthy();
  });
});

describe('WeighInCard direction', () => {
  const ok = { kind: 'ok' as const, currentAvgKg: 80, previousAvgKg: 80.4, deltaKg: -0.4 };
  const card = (over: Partial<Parameters<typeof WeighInCard>[0]>) => (
    <WeighInCard today={null} trend={ok} unit="kg" onSave={() => {}} {...over} />
  );

  it('shows the direction under the trend', async () => {
    await render(card({ direction: 'On track' }));
    expect(screen.getByTestId('weighin-direction')).toHaveTextContent('On track');
    expect(screen.queryByText(/Water, salt/)).toBeNull(); // the scale note is on Progress now
  });

  it('says nothing more when there is no trend or no direction', async () => {
    await render(card({ direction: 'Not enough weigh-ins for a direction yet', trend: { kind: 'not-enough' } }));
    expect(screen.queryByTestId('weighin-direction')).toBeNull();
    await render(card({ direction: null }));
    expect(screen.queryByTestId('weighin-direction')).toBeNull();
  });
});
