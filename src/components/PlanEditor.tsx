/**
 * The planned-sets table (type, reps, to failure, rest; target time and rest for timed exercises) shared by the routine builder and the
 * custom scheme editor. Tap a set's label for its type or to delete it.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SetLabelChip } from '@/components/SetLabelChip';
import { ActionSheet, type SheetOption } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';
import { Button, Row, T } from '@/components/ui';
import { SET_TYPE_HELP, SET_TYPE_LABEL, SET_TYPES } from '@/db/types';
import { followers, type FlowField } from '@/lib/planFlow';
import type { SchemeSet } from '@/lib/schemes';
import { setLabels } from '@/lib/setFormat';
import { fontFamily, radius, space, touch, useTheme } from '@/theme';

/** reps = false for timed exercises (plank, cardio, carries): sets, target time and rest are planned. */
export function PlanEditor<S extends SchemeSet>({ sets, onChange, reps = true }: { sets: S[]; onChange: (sets: S[]) => void; reps?: boolean }) {
  const { c } = useTheme();
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const labels = setLabels(sets);

  /**
   * The sets following the field being typed in, picked before its first change: typing "300" goes
   * through 0:30, which must not pick up a set that rests 30 s.
   */
  const editing = useRef<{ key: string; followers: number[] } | null>(null);
  const endEdit = () => {
    editing.current = null;
  };

  /** Fields the app just filled in (rest-pause defaults), outlined for a moment so the change isn't a surprise. */
  const [flash, setFlash] = useState<string[]>([]);
  useEffect(() => {
    if (!flash.length) return;
    const t = setTimeout(() => setFlash([]), 1800);
    return () => clearTimeout(t);
  }, [flash]);

  /** Changing a set TO rest-pause: its reps become 1–5 and the set above rests 30 s (the "2 + rest-pause" scheme). Only then. */
  const pickType = (j: number, t: S['type']) => {
    if (t !== 'rest_pause' || sets[j].type === 'rest_pause') return patch(j, { type: t });
    const keys: string[] = [];
    if (reps) keys.push(`${j}:reps`);
    if (j > 0) keys.push(`${j - 1}:rest`);
    onChange(
      sets.map((s, k) =>
        k === j ? { ...s, type: t, ...(reps ? { rep_min: 1, rep_max: 5 } : {}) } : k === j - 1 ? { ...s, rest_after_s: 30 } : s,
      ),
    );
    setFlash(keys);
  };

  const patch = (j: number, p: Partial<SchemeSet>) => onChange(sets.map((s, k) => (k === j ? { ...s, ...p } : s)));

  /** A typed value: also given to the sets below that matched the old one. */
  const typeInto = (j: number, field: FlowField, value: number | null) => {
    const key = `${j}:${field}:${sets.length}`;
    if (editing.current?.key !== key) editing.current = { key, followers: followers(sets, j, field) };
    const also = editing.current.followers;
    // A follower turned into a warm-up since it was picked stays as it is.
    onChange(sets.map((s, k) => (k === j || (also.includes(k) && s.type !== 'warmup') ? { ...s, [field]: value } : s)));
  };

  const menuOptions = (): SheetOption[] => {
    if (menuFor == null || !sets[menuFor]) return [];
    const j = menuFor;
    const opts: SheetOption[] = SET_TYPES.map((t) => ({
      label: SET_TYPE_LABEL[t],
      detail: SET_TYPE_HELP[t],
      selected: sets[j].type === t,
      onPress: () => pickType(j, t),
    }));
    if (sets.length > 1) {
      opts.push({ label: 'Delete set', destructive: true, onPress: () => onChange(sets.filter((_, k) => k !== j)) });
    }
    return opts;
  };

  const addSet = () => {
    const last = sets[sets.length - 1];
    // An empty plan (e.g. a custom scheme imported with no sets) starts from a plain working set.
    const next = (last
      ? { ...last, type: last.type === 'warmup' ? 'working' : last.type }
      : { type: 'working', rep_min: 8, rep_max: 12, to_failure: false, rir: null, rest_after_s: 90 }) as S;
    onChange([...sets, next]);
  };

  return (
    <View style={{ gap: space.xs }}>
      <View style={styles.setRow}>
        <T variant="caption" muted style={{ width: LABEL_W, textAlign: 'center' }}>
          Set
        </T>
        {reps ? (
          <>
            <T variant="caption" muted style={{ flex: 2, textAlign: 'center' }}>
              Reps
            </T>
            <T variant="caption" muted style={styles.failCol}>
              Failure
            </T>
          </>
        ) : (
          <T variant="caption" muted style={{ flex: 1.2, textAlign: 'center' }}>
            Target
          </T>
        )}
        <T variant="caption" muted style={{ flex: 1.2, textAlign: 'center' }}>
          Rest
        </T>
      </View>
      {sets.map((s, j) => (
        <View
          key={j}
          style={[styles.setRow, { borderLeftColor: s.type === 'working' ? 'transparent' : c.highlight }]}
          testID="routine-set-row"
        >
          <SetLabelChip label={labels[j]} working={s.type === 'working'} onPress={() => setMenuFor(j)} width={LABEL_W} />
          {reps ? (
            <>
              <Row gap={space.xs} style={{ flex: 2 }}>
                <DraftField value={s.rep_min} format={String} parse={parseReps} onCommit={(v) => typeInto(j, 'rep_min', v)} onDone={endEdit} label="Min reps" testID="routine-rep-min" flash={flash.includes(`${j}:reps`)} />
                <T muted>–</T>
                <DraftField value={s.rep_max} format={String} parse={parseReps} onCommit={(v) => typeInto(j, 'rep_max', v)} onDone={endEdit} label="Max reps" testID="routine-rep-max" flash={flash.includes(`${j}:reps`)} />
              </Row>
              <Pressable
                onPress={() => patch(j, { to_failure: !s.to_failure })}
                accessibilityRole="switch"
                accessibilityState={{ checked: s.to_failure }}
                accessibilityLabel="To failure"
                style={[styles.failCol, styles.chip, { backgroundColor: s.to_failure ? c.accent : c.surfaceAlt }]}
              >
                <T variant="small" weight="700" color={s.to_failure ? c.accentText : c.textMuted}>
                  F
                </T>
              </Pressable>
            </>
          ) : (
            <View style={{ flex: 1.2 }}>
              <PlanTimeField value={s.target_duration_s ?? null} onCommit={(v) => typeInto(j, 'target_duration_s', v)} onDone={endEdit} label="Target time" testID="routine-target" />
            </View>
          )}
          <View style={{ flex: 1.2 }}>
            <PlanTimeField value={s.rest_after_s} onCommit={(v) => typeInto(j, 'rest_after_s', v)} onDone={endEdit} label="Rest" testID="routine-rest" flash={flash.includes(`${j}:rest`)} />
          </View>
        </View>
      ))}
      <Row style={{ justifyContent: 'center' }}>
        <Button title="+ Add set" variant="ghost" onPress={addSet} testID="routine-add-set" />
        <Button
          title="− Remove set"
          variant="ghost"
          disabled={sets.length <= 1}
          onPress={() => onChange(sets.slice(0, -1))}
          testID="routine-remove-set"
        />
      </Row>
      <T variant="caption" muted center>
        Tap a set&apos;s number to change its type or delete that set. W = warm-up, D = drop set, RP = rest-pause, M =
        myo-reps mini-set. Typing a new value also changes the sets below that had the old one.
      </T>
      <ActionSheet visible={menuFor != null} title="Set type" options={menuOptions()} onClose={() => setMenuFor(null)} />
    </View>
  );
}

const LABEL_W = 44;

const parseReps = (t: string): number | null => {
  if (!/^\d+$/.test(t.trim())) return null;
  const n = Number(t);
  return n >= 1 && n <= 50 ? n : null;
};

function PlanTimeField({
  value,
  onCommit,
  onDone,
  label,
  testID,
  flash,
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  onDone: () => void;
  label: string;
  testID: string;
  flash?: boolean;
}) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TimeField
      seconds={value}
      onChangeSeconds={onCommit}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        onDone();
      }}
      accessibilityLabel={label}
      testID={testID}
      placeholder="–"
      placeholderTextColor={c.textMuted}
      style={[styles.input, { color: c.text, backgroundColor: c.surfaceAlt, borderColor: focused || flash ? c.highlight : 'transparent' }]}
    />
  );
}

/** A small numeric field that keeps half-typed text and commits when it parses. */
function DraftField({
  value,
  format,
  parse,
  onCommit,
  onDone,
  label,
  testID,
  flash,
}: {
  value: number | null;
  format: (n: number) => string;
  parse: (t: string) => number | null;
  onCommit: (v: number | null) => void;
  onDone: () => void;
  label: string;
  testID?: string;
  flash?: boolean;
}) {
  const { c } = useTheme();
  const shown = value == null ? '' : format(value);
  const [text, setText] = useState(shown);
  const [prev, setPrev] = useState(shown);
  const [focused, setFocused] = useState(false);
  // Follow outside changes (rep range sheet, copied set) without fighting the user's typing.
  if (shown !== prev) {
    setPrev(shown);
    if (parse(text) !== value) setText(shown);
  }
  return (
    <TextInput
      value={text}
      onChangeText={(t) => {
        setText(t);
        if (t.trim() === '') onCommit(null);
        else {
          const v = parse(t);
          if (v != null) onCommit(v);
        }
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(shown);
        onDone();
      }}
      keyboardType="number-pad"
      selectTextOnFocus
      accessibilityLabel={label}
      testID={testID}
      placeholder="–"
      placeholderTextColor={c.textMuted}
      style={[styles.input, { flex: 1, color: c.text, backgroundColor: c.surfaceAlt, borderColor: focused || flash ? c.highlight : 'transparent' }]}
    />
  );
}

const styles = StyleSheet.create({
  /** Every row (and the header) has the left border so columns line up; non-working sets colour it. */
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  failCol: { width: 56, textAlign: 'center' },
  chip: { minHeight: touch.min, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: touch.min, borderRadius: radius.sm, borderWidth: 1.5, textAlign: 'center', fontFamily, fontVariant: ['tabular-nums'], fontSize: 16, fontWeight: '600', paddingHorizontal: 4 },
});
