import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { T } from '../ui';

// Switching fontVariant from an array to undefined on a mounted Text made React Native diff it to
// null and crash in processFontVariant (seen on the Health day pager), so it is always an array.
describe('T fontVariant', () => {
  it('is an array with and without num', async () => {
    await render(
      <>
        <T testID="plain">1</T>
        <T testID="num" num>1</T>
        <T testID="number" variant="number">1</T>
      </>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('plain').props.style).fontVariant).toEqual([]);
    expect(StyleSheet.flatten(screen.getByTestId('num').props.style).fontVariant).toEqual(['tabular-nums']);
    expect(StyleSheet.flatten(screen.getByTestId('number').props.style).fontVariant).toEqual(['tabular-nums']);
  });
});
