/**
 * Timer-style time entry: digits only, on the number pad. "1" reads 0:01, "130" reads 1:30, and
 * backspace drops the last digit. The first digit typed into a field replaces what was there.
 */
import { useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import { formatTimerDigits, secondsToTimerDigits, timerDigitsToSeconds } from '@/lib/dates';
import { fontFamily } from '@/theme';

const MAX_DIGITS = 6;

/** The digits after an edit. Where the caret was doesn't matter: typing appends, deleting drops the last. */
function nextDigits(digits: string, shown: string, text: string, fresh: boolean): string {
  if (text.length === shown.length + 1) {
    let i = 0;
    while (i < shown.length && shown[i] === text[i]) i++;
    const typed = text[i];
    if (!/\d/.test(typed)) return digits;
    if (fresh) return typed;
    return (digits + typed).replace(/^0+(?=\d{6})/, '').slice(0, MAX_DIGITS);
  }
  if (text.length === shown.length - 1) return digits.slice(0, -1);
  // Anything else (a paste, or the whole text replaced): keep just the digits.
  return text.replace(/\D/g, '').slice(0, MAX_DIGITS);
}

const digitsFor = (seconds: number | null) => (seconds == null ? '' : secondsToTimerDigits(seconds));

/** TextInput props for a time in seconds; spread them on a TextInput or a Field. */
export function useTimeInput(value: number | null, onChange: (seconds: number | null) => void) {
  const [state, setState] = useState(() => ({ digits: digitsFor(value), value, fresh: true }));
  // Follow outside changes (±15s, a copied set) without fighting the user's typing.
  if (state.value !== value) setState({ digits: digitsFor(value), value, fresh: true });
  const { digits, fresh } = state;
  const shown = digits === '' ? '' : formatTimerDigits(digits);
  return {
    value: shown,
    onChangeText: (text: string) => {
      const next = nextDigits(digits, shown, text, fresh);
      const seconds = next === '' ? null : timerDigitsToSeconds(next);
      setState({ digits: next, value: seconds, fresh: false });
      if (seconds !== value) onChange(seconds);
    },
    onFocus: () => setState((s) => ({ ...s, fresh: true })),
    // A field stays focused after the keyboard is hidden, so tapping it again sends no focus event.
    onPressIn: () => setState((s) => ({ ...s, fresh: true })),
    // "1:90" reads back as 2:30 once you leave the field.
    onBlur: () => setState((s) => ({ ...s, digits: digitsFor(s.value) })),
    keyboardType: 'number-pad' as const,
    // Caret pinned to the end, so backspace always has a digit in front of it.
    selection: { start: shown.length, end: shown.length },
  };
}

export function TimeField({
  seconds,
  onChangeSeconds,
  onFocus,
  onBlur,
  onPressIn,
  ...props
}: Omit<TextInputProps, 'value' | 'onChangeText'> & {
  seconds: number | null;
  onChangeSeconds: (seconds: number | null) => void;
}) {
  const time = useTimeInput(seconds, onChangeSeconds);
  return (
    <TextInput
      {...props}
      style={[{ fontFamily }, props.style]}
      {...time}
      onFocus={(e) => {
        time.onFocus();
        onFocus?.(e);
      }}
      onPressIn={(e) => {
        time.onPressIn();
        onPressIn?.(e);
      }}
      onBlur={(e) => {
        time.onBlur();
        onBlur?.(e);
      }}
    />
  );
}
