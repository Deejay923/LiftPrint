import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { DateSwitcher } from '../DateSwitcher';
import { DaySwipe } from '../DaySwipe';

async function swipeNext() {
  await act(async () => {
    fireGestureHandler(getByGestureTestId('day-swipe'), [
      { state: State.BEGAN, translationX: 0, velocityX: 0 },
      { state: State.ACTIVE, translationX: 0, velocityX: 0 },
      { translationX: -600, velocityX: 0 },
      { state: State.END, translationX: -600, velocityX: 0 },
    ]);
  });
}

it('the next arrow stops at max', async () => {
  const onChange = jest.fn();
  await render(<DateSwitcher date="2026-11-10" max="2026-11-10" onChange={onChange} />);
  await fireEvent.press(screen.getByTestId('date-next'));
  expect(onChange).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('date-prev'));
  expect(onChange).toHaveBeenCalledWith('2026-11-09');
});

it.each([
  ['2026-11-10', 0],
  ['2026-11-11', 1],
])('a swipe to the next day with max %s', async (max, times) => {
  const onChange = jest.fn();
  await render(
    <GestureHandlerRootView>
      <DaySwipe date="2026-11-10" max={max} onChange={onChange}>
        <Text>day</Text>
      </DaySwipe>
    </GestureHandlerRootView>,
  );
  await swipeNext();
  expect(onChange).toHaveBeenCalledTimes(times);
});
