import { memo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SetLabelChip } from '@/components/SetLabelChip';
import { ActionSheet, type SheetOption } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';
import { T } from '@/components/ui';
import type { ExerciseRow } from '@/db/exercises';
import type { SetPatch, SetRow as SetData } from '@/db/workouts';
import { formatDuration } from '@/lib/dates';
import { kmhFrom, kmhTo, machineSettings, resistanceLabel, speedUnitFor } from '@/lib/cardio';
import { hasReps, isUnilateral, trackMode } from '@/lib/exercise';
import { describePlates, platesFor } from '@/lib/plates';
import { copyFromPrevious, formatPrevious, formatRpe, repTarget } from '@/lib/setFormat';
import {
  displayWeight,
  distanceUnitFor,
  formatNumber,
  makeStoredWeight,
  metresFrom,
  carryFrom,
  carryTo,
  carryUnitFor,
  metresTo,
  parseDecimal,
  WEIGHT_INCREMENT,
  type WeightUnit,
} from '@/lib/units';
import { fontFamily, radius, space, touch, useTheme } from '@/theme';

type FieldKey = 'weight' | 'rightWeight' | 'reps' | 'left' | 'right' | 'duration' | 'distance' | 'incline' | 'speed' | 'resistance';

/** Column widths shared with the header row in the exercise card. */
export const COL = { label: 44, fail: 32, check: 48 } as const;
/** Left-edge stripe width; headers add the same left padding to stay aligned. */
export const STRIPE = 3;

/**
 * A text field that keeps what the user is typing ("102." stays "102.") but follows the stored
 * value when it really changes from outside (copying last time's set, a stepper tap).
 */
function useFieldText(value: string, parse: (t: string) => number | null = parseDecimal): [string, (t: string) => void] {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  // Adjusting state while rendering when a prop changes (React's recommended pattern).
  if (value !== prev) {
    setPrev(value);
    if (parse(text) !== parse(value)) setText(value);
  }
  return [text, setText];
}

/** Placeholder for a machine setting: last time's value if there was one, else the field name. */
const prevText = (v: number | null | undefined, suffix: string, fallback: string): string =>
  v == null ? fallback : `${formatNumber(v, 1)}${suffix}`;

/** Whole or half reps ("7", "7.5"), including half-typed ("7."). Anything else isn't accepted. */
const REPS_TEXT = /^\d*([.,][05]?)?$/;

export interface SetRowProps {
  label: string;
  set: SetData;
  exercise: ExerciseRow;
  unit: WeightUnit;
  previous?: SetData;
  /** Barbell and plate-loaded exercises: the bar and plates in `unit`, for the plate readout. `sides` 1 = one-arm horn. */
  plates?: { bar: number; plates: number[]; sides?: 1 | 2 };
  /** Settings → Rate sets: long-press F opens the RPE picker. */
  rpeEnabled?: boolean;
  onPatch: (setId: string, patch: SetPatch) => void;
  onToggle: (setId: string) => void;
  onLabelPress: (setId: string) => void;
}

export const SetRow = memo(function SetRow({ label, set, exercise, unit, previous, plates, rpeEnabled, onPatch, onToggle, onLabelPress }: SetRowProps) {
  const { c } = useTheme();
  const [focused, setFocused] = useState<FieldKey | null>(null);
  const perSide = isUnilateral(exercise);
  const log = exercise.log_type;
  const du = distanceUnitFor(unit);
  const [rpeOpen, setRpeOpen] = useState(false);
  const carry = trackMode(exercise);
  const cu = carryUnitFor(unit);
  const done = Boolean(set.completed);
  const canFail = hasReps(exercise);
  const failed = set.hit_failure === 1;
  /** Rated below 10: the F cell shows the number instead. */
  const rated = set.rpe != null && set.rpe < 10;

  const weightStr = (() => {
    const w = displayWeight(set, unit);
    return w == null ? '' : formatNumber(w);
  })();
  const rightStr = (() => {
    const w = displayWeight(
      { weight_kg: set.right_weight_kg, weight_input: set.right_weight_input, input_unit: set.input_unit },
      unit,
    );
    return w == null ? '' : formatNumber(w);
  })();

  const [weight, setWeight] = useFieldText(weightStr);
  const [rightWeight, setRightWeight] = useFieldText(rightStr);
  const [reps, setReps] = useFieldText(set.reps == null ? '' : String(set.reps));
  const [left, setLeft] = useFieldText(set.reps_left == null ? '' : String(set.reps_left));
  const [right, setRight] = useFieldText(set.reps_right == null ? '' : String(set.reps_right));
  const [distance, setDistance] = useFieldText(set.distance_m == null ? '' : formatNumber(metresTo(set.distance_m, du), 2));
  const [carryDist, setCarryDist] = useFieldText(set.distance_m == null ? '' : formatNumber(carryTo(set.distance_m, cu), 1));
  // Two decimals, unrounded speed: a value typed with a second decimal must read back as typed,
  // or useFieldText rewrites the field mid-typing.
  const [incline, setIncline] = useFieldText(set.incline_pct == null ? '' : formatNumber(set.incline_pct, 2));
  const [speed, setSpeed] = useFieldText(set.speed_kmh == null ? '' : formatNumber(kmhTo(set.speed_kmh, du, false), 2));
  const [level, setLevel] = useFieldText(set.resistance == null ? '' : formatNumber(set.resistance, 2));
  const machine = log === 'duration' || log === 'distance_duration' ? machineSettings(exercise.id) : [];
  const su = speedUnitFor(du);

  const patch = (p: SetPatch) => onPatch(set.id, p);

  const setWeightValue = (v: number | null) => {
    const sw = makeStoredWeight(v, unit);
    patch({ weight_kg: sw.weight_kg, weight_input: sw.weight_input, input_unit: v == null ? set.input_unit : unit });
  };
  const setRightValue = (v: number | null) => {
    const sw = makeStoredWeight(v, unit);
    // Both sides share input_unit; typing a right weight in the current unit re-expresses the left too.
    const leftW = displayWeight(set, unit);
    patch({
      right_weight_kg: sw.weight_kg,
      right_weight_input: sw.weight_input,
      ...(v != null && set.input_unit !== unit && leftW != null
        ? { ...makeStoredWeight(leftW, unit) }
        : {}),
      input_unit: v != null ? unit : set.input_unit,
    });
  };

  const showRightWeight = perSide && set.right_weight_kg != null;
  const weightLabel =
    exercise.load_type === 'assisted' ? `assist ${unit}` : log === 'bodyweight_reps' || exercise.load_type === 'bodyweight_plus' ? `+${unit}` : unit;
  const target = repTarget(set);

  const input = (
    key: FieldKey,
    value: string,
    onText: (t: string) => void,
    placeholder: string,
    a11y: string,
    flex = 1,
  ) => (
    <TextInput
      value={value}
      onChangeText={onText}
      onFocus={() => setFocused(key)}
      onBlur={() => setFocused((f) => (f === key ? null : f))}
      keyboardType="decimal-pad"
      selectTextOnFocus
      placeholder={placeholder}
      placeholderTextColor={c.textMuted}
      accessibilityLabel={a11y}
      testID={`set-${key}`}
      style={fieldStyle(key, flex)}
    />
  );

  const fieldStyle = (key: FieldKey, flex: number) => [
    styles.input,
    {
      flex,
      color: c.text,
      backgroundColor: done ? 'transparent' : c.surfaceAlt,
      borderColor: focused === key ? c.highlight : 'transparent',
    },
  ];

  const timeInput = (flex = 1) => (
    <TimeField
      seconds={set.duration_s}
      onChangeSeconds={(v) => patch({ duration_s: v })}
      onFocus={() => setFocused('duration')}
      onBlur={() => setFocused((f) => (f === 'duration' ? null : f))}
      placeholder={set.target_duration_s == null ? 'm:ss' : formatDuration(set.target_duration_s)}
      placeholderTextColor={c.textMuted}
      accessibilityLabel="Time"
      testID="set-duration"
      style={fieldStyle('duration', flex)}
    />
  );

  const step = (key: FieldKey, delta: number) => {
    const inc = WEIGHT_INCREMENT[unit];
    if (key === 'weight') setWeightValue(Math.max(0, (displayWeight(set, unit) ?? 0) + delta * inc));
    if (key === 'rightWeight')
      setRightValue(
        Math.max(
          0,
          (displayWeight({ weight_kg: set.right_weight_kg, weight_input: set.right_weight_input, input_unit: set.input_unit }, unit) ??
            displayWeight(set, unit) ??
            0) + delta * inc,
        ),
      );
    if (key === 'reps') patch({ reps: Math.max(0, (set.reps ?? 0) + delta) });
    if (key === 'left') patch({ reps_left: Math.max(0, (set.reps_left ?? 0) + delta) });
    if (key === 'right') patch({ reps_right: Math.max(0, (set.reps_right ?? 0) + delta) });
    if (key === 'duration') patch({ duration_s: Math.max(0, (set.duration_s ?? 0) + delta * 15) });
    if (key === 'incline') patch({ incline_pct: Math.max(0, Math.round(((set.incline_pct ?? 0) + delta * 0.5) * 10) / 10) });
    if (key === 'speed') patch({ speed_kmh: kmhFrom(Math.max(0, Math.round((kmhTo(set.speed_kmh ?? 0, du) + delta * 0.1) * 10) / 10), du) });
    if (key === 'resistance') patch({ resistance: Math.max(0, (set.resistance ?? 0) + delta) });
  };

  const stepLabels = (key: FieldKey): [string, string] => {
    if (key === 'weight' || key === 'rightWeight') return [`−${WEIGHT_INCREMENT[unit]}`, `+${WEIGHT_INCREMENT[unit]}`];
    if (key === 'duration') return ['−15s', '+15s'];
    if (key === 'incline') return ['−0.5%', '+0.5%'];
    if (key === 'speed') return ['−0.1', '+0.1'];
    return ['−1', '+1'];
  };

  const repsField = (key: 'reps' | 'left' | 'right', value: string, setText: (t: string) => void, ph: string, a11y: string, flex?: number) =>
    input(
      key,
      value,
      (t) => {
        if (!REPS_TEXT.test(t)) return;
        setText(t);
        const column = key === 'reps' ? 'reps' : key === 'left' ? 'reps_left' : 'reps_right';
        patch({ [column]: parseDecimal(t) });
      },
      ph,
      a11y,
      flex,
    );

  const weightField = (key: 'weight' | 'rightWeight', value: string, setText: (t: string) => void, apply: (v: number | null) => void, ph: string) =>
    input(
      key,
      value,
      (t) => {
        setText(t);
        apply(parseDecimal(t));
      },
      ph,
      key === 'weight' ? `Weight (${weightLabel})` : `Right side weight (${unit})`,
    );

  return (
    <View>
      <View
        style={[
          styles.row,
          styles.stripe,
          { backgroundColor: done ? c.successSoft : 'transparent', borderLeftColor: set.type === 'working' ? 'transparent' : c.highlight },
        ]}
        testID={done ? 'set-row-done' : 'set-row'}
      >
        <SetLabelChip
          label={label}
          working={set.type === 'working'}
          onPress={() => onLabelPress(set.id)}
          width={COL.label}
        />

        <Pressable
          style={styles.previous}
          disabled={!previous}
          onPress={() => previous && patch(copyFromPrevious(previous))}
          accessibilityRole="button"
          accessibilityLabel={previous ? `Copy last time: ${formatPrevious(previous, exercise, unit)}` : 'No previous set'}
        >
          <T variant="small" muted numberOfLines={1}>
            {formatPrevious(previous, exercise, unit)}
          </T>
        </Pressable>

        {log === 'weight_duration' ? (
          <>
            {weightField('weight', weight, setWeight, setWeightValue, weightLabel)}
            {carry !== 'duration'
              ? input('distance', carryDist, (t) => { setCarryDist(t); const v = parseDecimal(t); patch({ distance_m: v == null ? null : carryFrom(v, cu) }); }, cu, `Distance (${cu})`)
              : null}
            {carry !== 'distance' ? timeInput() : null}
          </>
        ) : log === 'duration' ? (
          timeInput(1.4)
        ) : log === 'distance_duration' ? (
          <>
            {input('distance', distance, (t) => { setDistance(t); const v = parseDecimal(t); patch({ distance_m: v == null ? null : metresFrom(v, du) }); }, du, `Distance (${du})`)}
            {timeInput()}
          </>
        ) : (
          <>
            {weightField('weight', weight, setWeight, setWeightValue, weightLabel)}
            {perSide ? (
              <>
                {repsField('left', left, setLeft, target ? `L ${target}` : 'L', 'Left reps', 0.9)}
                {repsField('right', right, setRight, target ? `R ${target}` : 'R', 'Right reps', 0.9)}
              </>
            ) : (
              repsField('reps', reps, setReps, target || 'reps', 'Reps')
            )}
          </>
        )}

        {canFail && set.type !== 'warmup' ? (
          <Pressable
            onPress={() => patch({ hit_failure: failed ? 0 : 1, ...(rpeEnabled || set.rpe != null ? { rpe: failed ? null : 10 } : {}) })}
            onLongPress={rpeEnabled ? () => setRpeOpen(true) : undefined}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: failed || rated }}
            accessibilityLabel={`Set ${label} went to failure`}
            accessibilityHint={rpeEnabled ? 'Long-press to rate the set' : undefined}
            testID={failed ? 'failure-mark' : 'failure-toggle'}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.check, { width: COL.fail, backgroundColor: failed || rated ? c.accent : c.surfaceAlt }]}
          >
            <T weight="700" color={failed || rated ? c.accentText : c.textMuted}>
              {rated ? formatRpe(set.rpe!) : 'F'}
            </T>
          </Pressable>
        ) : canFail ? (
          <View style={{ width: COL.fail }} />
        ) : null}

        <Pressable
          onPress={() => onToggle(set.id)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={`Set ${label} done`}
          testID="set-check"
          style={[styles.check, { width: COL.check, backgroundColor: done ? c.success : c.surfaceAlt }]}
        >
          <T weight="700" color={done ? c.onSuccess : c.textMuted}>
            ✓
          </T>
        </Pressable>
      </View>

      <ActionSheet
        visible={rpeOpen}
        title="How hard was it? 10 = nothing left · 9 = 1 more rep · 8 = 2 more"
        options={rpeOptions(set.rpe, (v) => patch({ rpe: v, hit_failure: v === 10 ? 1 : 0 }))}
        onClose={() => setRpeOpen(false)}
      />
      {showRightWeight ? (
        <View style={[styles.row, { paddingLeft: COL.label + space.xs }]}>
          <T variant="small" muted style={{ flex: 1 }}>
            Right side weight
          </T>
          {weightField('rightWeight', rightWeight, setRightWeight, setRightValue, unit)}
          <View style={{ width: canFail ? COL.fail + space.xs + COL.check : COL.check }} />
        </View>
      ) : null}

      {machine.length > 0 ? (
        <View style={[styles.row, { paddingLeft: COL.label + space.xs }]} testID="machine-settings">
          <T variant="small" muted style={{ flex: 1 }}>
            Settings
          </T>
          {machine.includes('incline')
            ? input('incline', incline, (t) => { setIncline(t); patch({ incline_pct: parseDecimal(t) }); }, prevText(previous?.incline_pct, '%', 'incline %'), 'Incline (%)')
            : null}
          {machine.includes('speed')
            ? input('speed', speed, (t) => { setSpeed(t); const v = parseDecimal(t); patch({ speed_kmh: v == null ? null : kmhFrom(v, du) }); }, prevText(previous?.speed_kmh == null ? null : kmhTo(previous.speed_kmh, du), '', su), `Speed (${su})`)
            : null}
          {machine.includes('resistance')
            ? input('resistance', level, (t) => { setLevel(t); patch({ resistance: parseDecimal(t) }); }, prevText(previous?.resistance, '', resistanceLabel(exercise.id).toLowerCase()), resistanceLabel(exercise.id))
            : null}
          <View style={{ width: COL.check }} />
        </View>
      ) : null}

      {focused === 'weight' && plates && displayWeight(set, unit) ? (
        <T variant="caption" muted style={{ paddingLeft: COL.label + space.xs }} testID="plate-calc">
          {describePlates(platesFor(displayWeight(set, unit)!, plates.bar, plates.plates, plates.sides), plates.bar, unit, plates.sides)}
        </T>
      ) : null}
      {focused && focused !== 'distance' ? (
        <View style={[styles.stepper, { paddingLeft: COL.label + space.xs }]}>
          {stepLabels(focused).map((l, i) => (
            <Pressable
              key={l}
              onPress={() => step(focused, i === 0 ? -1 : 1)}
              accessibilityRole="button"
              accessibilityLabel={l}
              style={({ pressed }) => [styles.stepBtn, { backgroundColor: pressed ? c.border : c.surfaceAlt }]}
            >
              <T weight="600">{l}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
});

const RPE_DETAIL: Record<number, string> = { 10: 'Nothing left', 9: '1 more rep', 8: '2 more reps' };

/** 10 down to 6 in half steps, plus clearing a rating. */
function rpeOptions(current: number | null, pick: (v: number | null) => void): SheetOption[] {
  const opts: SheetOption[] = [];
  for (let v = 10; v >= 6; v -= 0.5) {
    opts.push({ label: formatRpe(v), detail: RPE_DETAIL[v], selected: current === v, onPress: () => pick(v) });
  }
  if (current != null) opts.push({ label: 'Clear rating', destructive: true, onPress: () => pick(null) });
  return opts;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: touch.min + 4, borderRadius: radius.sm, paddingVertical: 2 },
  previous: { flex: 1.3, minHeight: touch.min, justifyContent: 'center' },
  input: {
    minHeight: touch.min,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    textAlign: 'center',
    fontFamily,
    fontVariant: ['tabular-nums'],
    fontSize: 17,
    fontWeight: '600',
    paddingHorizontal: 4,
  },
  /** Non-working sets get a coloured left edge; every row has the border so columns line up. */
  stripe: { borderLeftWidth: STRIPE },
  check: { minHeight: touch.min, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', gap: space.sm, paddingVertical: space.xs },
  stepBtn: { flex: 1, minHeight: touch.min, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
