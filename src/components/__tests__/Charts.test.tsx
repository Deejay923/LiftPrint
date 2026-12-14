import { fireEvent, render, screen } from '@testing-library/react-native';

import { BarChart, barIndexAt } from '../BarChart';
import { LineChart } from '../LineChart';

const fmt = (v: number) => String(v);

async function laidOut(testID: string, width = 300) {
  await fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { width, height: 180 } } });
}

type Json = { type: string; props: Record<string, unknown>; children: Json[] | null };

/** react-native-svg draws into host elements, so read them from the rendered JSON tree. */
function all(): Json[] {
  const out: Json[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n === 'string') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const j = n as Json;
    out.push(j);
    (j.children ?? []).forEach(walk);
  };
  walk(screen.toJSON());
  return out;
}
function count(type: string) {
  return all().filter((n) => n.type === type).length;
}
function texts() {
  return all()
    .filter((n) => n.type === 'RNSVGTSpan')
    .map((n) => String(n.props.content));
}

describe('barIndexAt', () => {
  it('maps x to a bar and ignores touches outside the plot', () => {
    // width 300: plot runs 44..292 (248 px), 4 bars of 62 px
    expect(barIndexAt(10, 300, 4)).toBeNull();
    expect(barIndexAt(44, 300, 4)).toBe(0);
    expect(barIndexAt(110, 300, 4)).toBe(1);
    expect(barIndexAt(292, 300, 4)).toBe(3);
    expect(barIndexAt(299, 300, 4)).toBeNull();
    expect(barIndexAt(100, 300, 0)).toBeNull();
  });
});

describe('BarChart (vertical)', () => {
  const bars = [
    { key: 'a', value: 100, label: '1 Dec' },
    { key: 'b', value: null, label: '8 Dec' },
    { key: 'c', value: 50, label: '15 Dec' },
  ];

  it('draws a bar only for non-null values, with goal ticks', async () => {
    await render(<BarChart bars={bars} refValues={[120, null, 60]} formatY={fmt} accessibilityLabel="kcal" testID="bc" />);
    await laidOut('bc');
    expect(texts()).toEqual(expect.arrayContaining(['1 Dec', '15 Dec']));
    expect(texts()).not.toContain('8 Dec'); // only first and last labels
        expect(count('RNSVGRect')).toBe(2); // the null bucket is a gap
    // grid lines + 2 goal ticks
    const lines = count('RNSVGLine');
    expect(lines).toBeGreaterThanOrEqual(2);
  });

  it('selects the bar under the touch', async () => {
    const onSelect = jest.fn();
    await render(<BarChart bars={bars} formatY={fmt} onSelect={onSelect} accessibilityLabel="kcal" testID="bc" />);
    await laidOut('bc');
    // plot 44..292, 3 bars of ~82.7 px: x=250 is the third
    await fireEvent.press(screen.getByTestId('bc-plot'), { nativeEvent: { locationX: 250 } });
    expect(onSelect).toHaveBeenCalledWith(2);
    await fireEvent.press(screen.getByTestId('bc-plot'), { nativeEvent: { locationX: 5 } });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('says so when there is nothing to chart', async () => {
    await render(<BarChart bars={[{ key: 'a', value: null, label: 'x' }]} formatY={fmt} accessibilityLabel="kcal" testID="bc" />);
    expect(screen.getByText('Nothing to chart in this range yet.')).toBeTruthy();
  });
});

describe('BarChart (horizontal)', () => {
  it('renders a row per muscle with testIDs and both values', async () => {
    await render(
      <BarChart
        orientation="horizontal"
        bars={[
          { key: 'chest', label: 'Chest', value: 12, secondary: 9.5 },
          { key: 'lats', label: 'Lats', value: 0, secondary: 4 },
        ]}
        formatY={fmt}
        legend={{ primary: 'This week', secondary: 'Avg / week' }}
        accessibilityLabel="sets"
        testID="sets-chart"
      />,
    );
    expect(screen.getByTestId('sets-chest')).toBeTruthy();
    expect(screen.getByTestId('sets-lats')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('9.5')).toBeTruthy();
    expect(screen.getByText('This week')).toBeTruthy();
  });
});

describe('LineChart', () => {
  const day = 86_400_000;
  const points = [
    { x: 0, y: 80 },
    { x: day, y: 82 },
    { x: 2 * day, y: 81 },
  ];

  it('still draws one path and a dot per point without the new props', async () => {
    await render(<LineChart points={points} formatY={fmt} formatX={String} accessibilityLabel="w" />);
    await laidOut('line-chart');
        expect(count('RNSVGPath')).toBe(1);
    expect(count('RNSVGCircle')).toBe(3);
  });

  it('draws the line series as the path and the points as dots', async () => {
    const line = [
      { x: 0, y: 80 },
      { x: 2 * day, y: 81 },
    ];
    await render(<LineChart points={points} line={line} formatY={fmt} formatX={String} accessibilityLabel="w" />);
    await laidOut('line-chart');
        expect(count('RNSVGPath')).toBe(1);
    expect(count('RNSVGCircle')).toBe(4); // 3 dots + the latest-average marker
  });

  it('shows the reference line only inside the axis', async () => {
    const { rerender } = await render(
      <LineChart points={points} refLine={{ y: 81.5, label: 'Goal 81.5' }} formatY={fmt} formatX={String} accessibilityLabel="w" />,
    );
    await laidOut('line-chart');
    expect(texts()).toContain('Goal 81.5');
    await rerender(<LineChart points={points} refLine={{ y: 60, label: 'Goal 60' }} formatY={fmt} formatX={String} accessibilityLabel="w" />);
    expect(texts()).not.toContain('Goal 60');
  });
});
