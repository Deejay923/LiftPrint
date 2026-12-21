import { router } from 'expo-router';
import { memo, useMemo } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { WayChip } from '@/components/WayChip';
import { PrLine } from '@/components/PrLine';
import { COL, SetRow, STRIPE } from '@/components/SetRow';
import { Button, Card, Row, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, seedIsLandmine } from '@/data/exercises';
import type { SetRow as SetData, WorkoutExerciseFull } from '@/db/workouts';
import { carryColumns, hasBar, hasReps, isCompound, isUnilateral } from '@/lib/exercise';
import { firstTimeGuidance } from '@/lib/guidance';
import { photoUri } from '@/lib/photos';
import { alignPrevious } from '@/lib/previous';
import { bumpedWeight, failureFeedback, isFirstFailure, progressionFor } from '@/lib/progression';
import { describeHit, type PrHit } from '@/lib/prs';
import { describeSets, failureWindow, guidedLine, timedKind } from '@/lib/schemes';
import { setLabels } from '@/lib/setFormat';
import { displayWeight, distanceUnitFor, formatNumber, makeStoredWeight, type WeightUnit } from '@/lib/units';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, useTheme } from '@/theme';

/** The rep range of the first working set that has one (unticked first). */
export function firstRange(entry: WorkoutExerciseFull | null): { min: number; max: number } | null {
  if (!entry) return null;
  const work = entry.sets.filter((s) => s.type === 'working' && s.target_rep_min != null && s.target_rep_max != null);
  const s = work.find((x) => !x.completed) ?? work[0];
  return s ? { min: s.target_rep_min!, max: s.target_rep_max! } : null;
}

/** One exercise in the active workout: header, guidance, set rows and add/remove set. */
export const ExerciseCard = memo(function ExerciseCard({
  entry,
  prs,
  unit,
  previous,
  onPatch,
  onToggle,
  onLabelPress,
  onAddSet,
  onRemoveSet,
  showSetTip,
  onMenu,
  onUnitChange,
  schemeName,
  onScheme,
  siblingHint,
  onSwitchWay,
  onWarmups,
  guided,
  plates,
  caution,
  onDismissCaution,
}: {
  entry: WorkoutExerciseFull;
  /** Records broken in this workout, by set id. */
  prs: Map<string, PrHit[]>;
  /** This exercise's unit; can differ from the app-wide one (e.g. a kg-only machine). */
  unit: WeightUnit;
  onUnitChange: (weId: string, unit: WeightUnit) => void;
  previous: SetData[];
  onPatch: (setId: string, patch: Parameters<ReturnType<typeof useActiveWorkout>['patchSet']>[1]) => void;
  onToggle: (setId: string) => void;
  onLabelPress: (setId: string) => void;
  onAddSet: (weId: string) => Promise<void>;
  onRemoveSet: (setId: string) => Promise<void>;
  /** First exercise only, until the set menu has been used once. */
  showSetTip: boolean;
  onMenu: () => void;
  schemeName: string | null;
  onScheme: () => void;
  /** "Last on wide grip: 60 kg × 8": plain text, only for an exercise with no history of its own. */
  siblingHint?: string | null;
  onSwitchWay: (exerciseId: string) => void;
  onWarmups: () => void;
  guided: boolean;
  plates: { bar: Record<WeightUnit, number>; plates: Record<WeightUnit, number[]> };
  /** Show the "to failure on this lift needs safeties" note. */
  caution: boolean;
  onDismissCaution: () => void;
}) {
  const { c } = useTheme();
  const ex = entry.exercise;
  const labels = setLabels(entry.sets.map((s) => ({ type: s.type, to_failure: s.target_to_failure, rep_max: s.target_rep_max })));
  const prevAligned = alignPrevious(entry.sets, previous);
  const perSide = isUnilateral(ex);
  const window = failureWindow(ex);
  const hint = progressionFor(ex, previous, firstRange(entry), unit, window);
  const guide = guided ? guidedLine(entry.sets, window, timedKind(ex)) : null;
  const anyFailure = entry.sets.some((s) => s.target_to_failure && !s.completed);
  const nothingDone = !entry.sets.some((s) => s.completed);
  // Never logged: say how to find a starting weight (no made-up numbers). It stays until the first
  // tick, not the first keystroke: hiding it mid-typing shifts the row and the field loses a digit.
  const firstTime =
    previous.length === 0 && nothingDone
      ? firstTimeGuidance({ log_type: ex.log_type, load_type: ex.load_type, equipment: ex.equipment, compound: isCompound(ex) }, firstRange(entry))
      : null;
  // A file check: once per photo name, not on every keystroke in this card.
  const photo = useMemo(() => photoUri(ex.photo_uri), [ex.photo_uri]);
  const openPage = () => router.push({ pathname: '/exercise/[id]', params: { id: ex.id } });
  const offerWarmups =
    isCompound(ex) && ex.log_type === 'weight_reps' && nothingDone && !entry.sets.some((s) => s.type === 'warmup');
  const lastOpen = [...entry.sets].reverse().find((s) => !s.completed);
  // Plate-loaded machines show plates too, with no bar. A landmine loads one end of a bar whose
  // weight people don't agree on counting, so it gets no readout rather than a wrong one.
  const usesPlates = (hasBar(ex) || ex.equipment === 'plate_loaded') && ex.log_type === 'weight_reps' && !seedIsLandmine(ex.id);
  const bar = ex.equipment === 'plate_loaded' ? 0 : plates.bar[unit];
  // One-arm plate-loaded: the whole weight sits on that arm's horn, not split across two sides.
  const sides: 1 | 2 = ex.equipment === 'plate_loaded' && perSide ? 1 : 2;
  const plateList = plates.plates[unit];
  // Stable, so SetRow's memo still skips rows that didn't change.
  const plateSetup = useMemo(() => (usesPlates ? { bar, plates: plateList, sides } : undefined), [usesPlates, bar, plateList, sides]);
  const hasWeight = ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps' || ex.log_type === 'weight_duration';
  const otherUnit: WeightUnit = unit === 'kg' ? 'lb' : 'kg';
  const rpeEnabled = useSettings().settings.rpeEnabled;
  const columns =
    ex.log_type === 'duration'
      ? ['Time']
      : ex.log_type === 'weight_duration'
        ? [unit, ...carryColumns(ex, unit)]
      : ex.log_type === 'distance_duration'
        ? [distanceUnitFor(unit), 'Time']
        : [
            ex.load_type === 'assisted' ? 'Assist' : ex.log_type === 'bodyweight_reps' || ex.load_type === 'bodyweight_plus' ? `+${unit}` : unit,
            ...(perSide ? ['Left', 'Right'] : ['Reps']),
          ];

  return (
    <Card style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        {photo ? (
          <Pressable onPress={openPage} accessibilityRole="button" accessibilityLabel={`Your photo of ${ex.name}`}>
            <Image source={{ uri: photo }} style={[styles.thumb, { backgroundColor: c.surfaceAlt }]} testID="exercise-thumb" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Pressable onPress={openPage} accessibilityRole="link" accessibilityLabel={ex.name} accessibilityHint="Opens how to, history and records" testID="exercise-name">
            <T variant="title" numberOfLines={2}>
              {ex.name}
            </T>
          </Pressable>
          <T variant="small" muted>
            {MUSCLE_LABEL[ex.primary_muscle] ?? ex.primary_muscle} · {EQUIPMENT_LABEL[ex.equipment] ?? ex.equipment}
            {perSide ? ' · each side' : ''}
          </T>
          <Row gap={space.sm} style={{ flexWrap: 'wrap' }}>
            <WayChip exerciseId={ex.id} onChange={onSwitchWay} />
            {hasWeight ? (
              <Pressable onPress={onScheme} accessibilityRole="button" accessibilityLabel="Change scheme" testID="scheme-label" hitSlop={6}>
                <T variant="small" muted>
                  {schemeName ??
                    describeSets(
                      entry.sets
                        .filter((s) => s.type !== 'warmup')
                        .map((s) => ({ type: s.type, rep_min: s.target_rep_min, rep_max: s.target_rep_max, to_failure: Boolean(s.target_to_failure), rest_after_s: s.rest_after_s })),
                    )}{' '}
                  ▾
                </T>
              </Pressable>
            ) : null}
          </Row>
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`${ex.name} options`} style={styles.iconBtn}>
          <T variant="title">⋯</T>
        </Pressable>
      </Row>
      {hint ? (
        <ProgressionHint hint={hint} entry={entry} prevAligned={prevAligned} onPatch={onPatch} />
      ) : null}
      {siblingHint && previous.length === 0 ? (
        <T variant="small" muted testID="sibling-hint">
          {siblingHint}
        </T>
      ) : null}
      {firstTime ? (
        <T variant="small" muted testID="first-time-guidance">
          💡 {firstTime}
        </T>
      ) : null}
      {ex.setup_note ? (
        <View style={[styles.note, { backgroundColor: c.surfaceAlt }]}>
          <T variant="small">⚙ {ex.setup_note}</T>
        </View>
      ) : null}
      {entry.we.notes ? (
        <T variant="small" muted>
          📝 {entry.we.notes}
        </T>
      ) : null}
      {caution && anyFailure ? (
        <View style={[styles.hint, { backgroundColor: c.surfaceAlt }]} testID="failure-caution">
          <T variant="small" style={{ flex: 1 }}>
            ⚠ Going to failure on {ex.name}: use safety pins or a spotter.
          </T>
          <Button title="Got it" variant="ghost" onPress={onDismissCaution} />
        </View>
      ) : null}
      {perSide && ex.weaker_side && nothingDone ? (
        <T variant="small" muted>
          Start with your {ex.weaker_side === 'L' ? 'left' : 'right'} (weaker) side, and match its reps on the other.
        </T>
      ) : null}
      {guide ? (
        <T variant="small" weight="600" color={c.accentInk} testID="guided-line">
          {guide}
        </T>
      ) : null}

      <View style={styles.colHeader}>
        <T variant="caption" muted style={{ width: COL.label, textAlign: 'center' }}>
          Set
        </T>
        <T variant="caption" muted style={{ flex: 1.3 }}>
          Previous
        </T>
        {columns.map((h, i) =>
          i === 0 && hasWeight ? (
            <Pressable
              key={h + i}
              onPress={() => onUnitChange(entry.we.id, otherUnit)}
              accessibilityRole="button"
              accessibilityLabel={`Weight in ${unit}. Switch ${ex.name} to ${otherUnit}`}
              testID="unit-toggle"
              hitSlop={8}
              style={[styles.unitToggle, { flex: 1, backgroundColor: c.surfaceAlt }]}
            >
              <T variant="caption" weight="700" color={c.accentInk}>
                {h} ⇄
              </T>
            </Pressable>
          ) : (
            <T key={h + i} variant="caption" muted style={{ flex: perSide && i > 0 ? 0.9 : 1, textAlign: 'center' }}>
              {h}
            </T>
          ),
        )}
        {hasReps(ex) ? (
          <T variant="caption" muted style={{ width: COL.fail, textAlign: 'center' }}>
            Fail
          </T>
        ) : null}
        <View style={{ width: COL.check }} />
      </View>

      {showSetTip ? (
        <T variant="caption" muted testID="set-menu-tip">
          Tip: tap a set number (1 ▾) to change its type or delete it. W = warm-up, D = drop set, RP = rest-pause,
          M = myo-reps mini-set. Tap F on a set if you went to failure.
        </T>
      ) : null}
      {entry.sets.map((s, i) => {
        const fb = guided ? failureFeedback(s, window, isFirstFailure(entry.sets, i)) : null;
        const pr = prs.get(s.id);
        return (
          <View key={s.id}>
            <SetRow
              label={labels[i]}
              set={s}
              exercise={ex}
              unit={unit}
              previous={prevAligned[i]}
              plates={plateSetup}
              rpeEnabled={rpeEnabled}
              onPatch={onPatch}
              onToggle={onToggle}
              onLabelPress={onLabelPress}
            />
            {pr ? (
              <PrLine indent={COL.label + space.xs} text={`${describeHit(pr[0], unit)}${pr.length > 1 ? ` +${pr.length - 1} more` : ''}`} />
            ) : null}
            {fb ? (
              <T variant="caption" color={fb.kind === 'in' ? c.success : c.warning} style={{ paddingLeft: COL.label + space.xs }} testID="failure-feedback">
                {fb.message}
              </T>
            ) : null}
          </View>
        );
      })}
      <Row style={{ justifyContent: 'center' }}>
        <Button title="+ Add set" variant="ghost" onPress={() => void onAddSet(entry.we.id)} testID="add-set" />
        <Button
          title="− Remove set"
          variant="ghost"
          disabled={!lastOpen}
          onPress={() => lastOpen && void onRemoveSet(lastOpen.id)}
          accessibilityLabel="Remove the last set not yet ticked"
          testID="remove-set"
        />
      </Row>
      {offerWarmups ? <Button title="+ Warm-up sets" variant="ghost" onPress={onWarmups} testID="add-warmups" /> : null}
    </Card>
  );
});

/**
 * One line of double-progression advice under the exercise name. After "add weight" the working
 * sets are already pre-filled heavier; "Keep" puts last time's weight back (and "Add" re-applies it).
 */
function ProgressionHint({
  hint,
  entry,
  prevAligned,
  onPatch,
}: {
  hint: NonNullable<ReturnType<typeof progressionFor>>;
  entry: WorkoutExerciseFull;
  prevAligned: (SetData | undefined)[];
  onPatch: (setId: string, patch: Parameters<ReturnType<typeof useActiveWorkout>['patchSet']>[1]) => void;
}) {
  const { c } = useTheme();
  const { unit, increment, lastWeight } = hint;
  const load = entry.exercise.load_type;
  const open = entry.sets
    .map((s, i) => ({ s, p: prevAligned[i] }))
    .filter((x): x is { s: SetData; p: SetData } => x.s.type === 'working' && !x.s.completed && x.p != null);
  const shown = (w: { weight_kg: number | null; weight_input: number | null; input_unit: WeightUnit | null }) => displayWeight(w, unit);
  const bumped = open.some(({ s, p }) => bumpedWeight(p, load, unit) === shown(s));
  const atLast = open.length > 0 && open.every(({ s, p }) => shown(s) === shown(p));

  const restore = () => {
    for (const { s, p } of open) {
      onPatch(s.id, {
        weight_kg: p.weight_kg,
        weight_input: p.weight_input,
        input_unit: p.input_unit,
        right_weight_kg: p.right_weight_kg,
        right_weight_input: p.right_weight_input,
      });
    }
  };
  const bump = () => {
    for (const { s, p } of open) {
      const next = bumpedWeight(p, load, unit);
      if (next == null) continue;
      // Per-side sets bump the right side too, the same as the pre-fill in insertExercise.
      const right =
        p.right_weight_kg != null
          ? bumpedWeight({ weight_kg: p.right_weight_kg, weight_input: p.right_weight_input, input_unit: p.input_unit }, load, unit)
          : null;
      onPatch(s.id, {
        ...makeStoredWeight(next, unit),
        ...(right != null ? { right_weight_kg: makeStoredWeight(right, unit).weight_kg, right_weight_input: right } : {}),
      });
    }
  };

  const action =
    hint.kind !== 'add_weight' || lastWeight == null
      ? null
      : bumped
        ? { title: `Keep ${formatNumber(lastWeight)} ${unit}`, onPress: restore }
        : atLast
          ? { title: `${load === 'assisted' ? '−' : '+'}${formatNumber(increment)} ${unit}`, onPress: bump }
          : null;

  return (
    <View style={[styles.hint, { backgroundColor: hint.kind === 'add_weight' ? c.highlightSoft : c.surfaceAlt }]} testID="progression-hint">
      <T variant="small" style={{ flex: 1 }} color={hint.kind === 'stay' ? c.textMuted : c.text}>
        {hint.message}
      </T>
      {action ? <Button title={action.title} variant="ghost" onPress={action.onPress} testID="progression-action" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.sm, paddingLeft: space.sm, minHeight: 36 },
  unitToggle: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, paddingVertical: 2 },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  colHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs, paddingLeft: STRIPE },
  note: { borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: space.xs },
  thumb: { width: 48, height: 48, borderRadius: radius.sm },
});
