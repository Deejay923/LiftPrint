import { useState } from 'react';
import { View } from 'react-native';

import { Field, Row, Segmented, T } from '@/components/ui';
import { space, useTheme } from '@/theme';

/** Common hypertrophy ranges. 5–12 covers all of them for a wide double-progression window. */
export const REP_RANGE_PRESETS = [
  { min: 5, max: 8 },
  { min: 6, max: 10 },
  { min: 8, max: 12 },
  { min: 5, max: 12 },
] as const;

const CUSTOM = 'custom';

/** Returns an error message, or null when the range is usable. */
export function validateRepRange(min: number, max: number): string | null {
  if (!Number.isInteger(min) || !Number.isInteger(max)) return 'Use whole numbers.';
  if (min < 1 || max > 30) return 'Keep the range between 1 and 30 reps.';
  if (min > max) return 'Min must be less than or equal to max.';
  return null;
}

const presetKey = (min: number, max: number) => `${min}-${max}`;

/**
 * Rep range chooser: quick presets plus Custom. Reused by Profile defaults and (stage 2c)
 * the routine builder and the in-workout "Rep range…" menu.
 */
export function RepRangePicker({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  const { c } = useTheme();
  const matching = REP_RANGE_PRESETS.find((p) => p.min === min && p.max === max);
  const [custom, setCustom] = useState(!matching);
  const [lo, setLo] = useState(String(min));
  const [hi, setHi] = useState(String(max));
  const [error, setError] = useState<string | null>(null);

  const selected = custom ? CUSTOM : presetKey(min, max);

  const pick = (key: string) => {
    if (key === CUSTOM) {
      setLo(String(min));
      setHi(String(max));
      setCustom(true);
      return;
    }
    const p = REP_RANGE_PRESETS.find((r) => presetKey(r.min, r.max) === key);
    if (!p) return;
    setCustom(false);
    setError(null);
    onChange(p.min, p.max);
  };

  const saveCustom = () => {
    const a = Number(lo);
    const b = Number(hi);
    const e = validateRepRange(a, b);
    setError(e);
    if (!e) onChange(a, b);
  };

  return (
    <View style={{ gap: space.sm }}>
      <Segmented
        options={[
          ...REP_RANGE_PRESETS.map((p) => ({ label: `${p.min}–${p.max}`, value: presetKey(p.min, p.max) })),
          { label: 'Custom', value: CUSTOM },
        ]}
        value={selected}
        onChange={pick}
      />
      {custom ? (
        <Row gap={space.md}>
          <Field
            testID="rep-min"
            label="Min reps"
            keyboardType="number-pad"
            value={lo}
            onChangeText={setLo}
            onEndEditing={saveCustom}
            style={{ flex: 1 }}
          />
          <Field
            testID="rep-max"
            label="Max reps"
            keyboardType="number-pad"
            value={hi}
            onChangeText={setHi}
            onEndEditing={saveCustom}
            style={{ flex: 1 }}
          />
        </Row>
      ) : null}
      {error ? (
        <T variant="caption" color={c.danger}>
          {error}
        </T>
      ) : null}
      <T variant="caption" muted>
        Pick a range where the top is a real challenge. When you reach the top on every set, add weight next time
        and work back up from the bottom.
      </T>
    </View>
  );
}
