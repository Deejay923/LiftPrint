import { fireEvent, render, screen } from '@testing-library/react-native';

import type { WeeklyScoreData } from '@/db/weeklyScore';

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
  it('shows the score, a count per row and the direction', async () => {
    await render(<WeeklyScoreCard data={data()} />);
    expect(screen.getByTestId('week-score-total')).toHaveTextContent('2 of 5');
    expect(screen.getByTestId('week-count-kcal')).toHaveTextContent('4/4');
    expect(screen.getByTestId('week-count-weighins')).toHaveTextContent('0/2');
    expect(screen.getByTestId('week-direction')).toHaveTextContent('Weight: On track');
    expect(screen.getByLabelText('Calories: 4 of 4, done')).toBeTruthy();
    expect(screen.getByLabelText('Weigh-ins: 0 of 2')).toBeTruthy();
  });

  it('hides the direction when there is none', async () => {
    await render(<WeeklyScoreCard data={data({ direction: null })} />);
    expect(screen.queryByTestId('week-direction')).toBeNull();
  });

  it('shrinks the "of N" when a row is off', async () => {
    const w = data();
    w.weeks[0] = { ...w.weeks[0], rows: w.weeks[0].rows.slice(0, 4), total: 4, hitCount: 2 };
    await render(<WeeklyScoreCard data={w} />);
    expect(screen.getByTestId('week-score-total')).toHaveTextContent('2 of 4');
    expect(screen.queryByTestId('week-row-weighins')).toBeNull();
  });

  it('opens the "how it is counted" sheet', async () => {
    await render(<WeeklyScoreCard data={data()} />);
    expect(screen.queryByTestId('week-info-sheet')).toBeNull();
    await fireEvent.press(screen.getByTestId('week-info'));
    expect(screen.getByTestId('week-info-sheet')).toBeTruthy();
    expect(screen.getByText(/Today's food is counted once the day is over/)).toBeTruthy();
  });
});

describe('WeeklyScoresSection', () => {
  it('lists the weeks, marks the best one and opens a week', async () => {
    await render(<WeeklyScoresSection data={data()} />);
    expect(screen.getByTestId('week-2026-12-14')).toBeTruthy();
    expect(screen.getByTestId('week-best')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('week-2026-12-07'));
    expect(screen.getByTestId('week-sheet')).toBeTruthy();
    expect(screen.getByTestId('week-row-protein')).toBeTruthy();
  });
});
