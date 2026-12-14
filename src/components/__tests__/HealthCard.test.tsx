import { fireEvent, render, screen } from '@testing-library/react-native';

import { ACTIVE_KCAL_SHORT, ACTIVE_KCAL_WHY } from '@/health/copy';
import { toKg } from '@/lib/units';

import { HealthCard } from '../HealthCard';

const ALL = ['Steps', 'ActiveCaloriesBurned', 'Weight'] as const;

function renderCard(props: Partial<Parameters<typeof HealthCard>[0]> = {}) {
  const onConnect = jest.fn();
  return render(
    <HealthCard
      status={{ kind: 'available', granted: [...ALL], history: true }}
      day={{ steps: 8412, activeKcal: 420, weight: { kg: toKg(184.6, 'lb'), time: new Date().toISOString() } }}
      unit="lb"
      updatedAt={null}
      onConnect={onConnect}
      {...props}
    />,
  ).then(() => onConnect);
}

describe('HealthCard', () => {
  it('renders nothing where Health Connect is unavailable', async () => {
    await renderCard({ status: { kind: 'unavailable' } });
    expect(screen.toJSON()).toBeNull();
  });

  it('offers to connect when nothing is granted', async () => {
    const onConnect = await renderCard({ status: { kind: 'available', granted: [], history: true }, day: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Connect Health Connect' }));
    expect(onConnect).toHaveBeenCalled();
  });

  it('shows steps, active calories and weight in the chosen unit', async () => {
    await renderCard();
    expect(screen.getByTestId('health-steps')).toHaveTextContent(/8,?412/);
    expect(screen.getByTestId('health-active-kcal')).toHaveTextContent(/420/);
    expect(screen.getByTestId('health-weight')).toHaveTextContent('Weight: 184.6 lb · Today');
  });

  it('always says active calories are not counted, and explains why on tap', async () => {
    await renderCard();
    expect(screen.getByText(`* ${ACTIVE_KCAL_SHORT}`)).toBeOnTheScreen();
    expect(screen.queryByText(ACTIVE_KCAL_WHY[1])).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Why active calories are not counted' }));
    for (const line of ACTIVE_KCAL_WHY) expect(screen.getByText(line)).toBeOnTheScreen();
  });

  it('hides what was not granted', async () => {
    await renderCard({ status: { kind: 'available', granted: ['Steps'], history: true } });
    expect(screen.getByTestId('health-steps')).toBeOnTheScreen();
    expect(screen.queryByTestId('health-active-kcal')).toBeNull();
    expect(screen.queryByTestId('health-weight')).toBeNull();
    expect(screen.queryByText(`* ${ACTIVE_KCAL_SHORT}`)).toBeNull();
  });

  it('shows a dash when a granted type has no data yet', async () => {
    await renderCard({ day: { steps: null, activeKcal: null, weight: null } });
    expect(screen.getByTestId('health-steps')).toHaveTextContent(/–/);
    expect(screen.getByTestId('health-weight')).toHaveTextContent('Weight: no weigh-ins in the last 90 days');
  });
});
