import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { formatHealthWeight } from '@/components/HealthCard';
import { Button, Card, Field, Row, Segmented, T } from '@/components/ui';
import type { Settings } from '@/db/settings';
import type { LatestWeight } from '@/health/healthConnect';
import {
  ACTIVITY_LABEL,
  flagsFromGoal,
  goalFromFlags,
  GOAL_NOTE,
  suggestGoals,
  type ActivityLevel,
  type BodyProfile,
  type GoalType,
  type NutritionGoals,
} from '@/lib/tdee';
import { CM_PER_IN, formatNumber, fromKg, parseDecimal, toKg, type WeightUnit } from '@/lib/units';
import { space, useTheme } from '@/theme';

const ACTIVITIES = Object.keys(ACTIVITY_LABEL) as ActivityLevel[];

interface Draft {
  sex: BodyProfile['sex'];
  age: string;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  weight: string;
  activity: ActivityLevel;
  goal: GoalType;
}

function draftFrom(profile: BodyProfile | null, unit: WeightUnit): Draft {
  const totalIn = profile ? profile.heightCm / CM_PER_IN : 0;
  return {
    sex: profile?.sex ?? 'male',
    age: profile ? String(profile.age) : '',
    heightCm: profile ? formatNumber(profile.heightCm, 0) : '',
    heightFt: profile ? String(Math.floor(totalIn / 12)) : '',
    heightIn: profile ? formatNumber(totalIn % 12, 0) : '',
    weight: profile ? formatNumber(fromKg(profile.weightKg, unit), 1) : '',
    activity: profile?.activity ?? 'moderate',
    goal: profile?.goal ?? 'maintain',
  };
}

/** Check-circle on toggles that can be combined, so they read as multi-select. */
function CheckIcon({ on }: { on: boolean }) {
  const { c } = useTheme();
  return <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={on ? c.accentText : c.textMuted} />;
}

/** Builds a profile from the draft, or returns an error message. */
function toProfile(d: Draft, unit: WeightUnit, heightUnit: 'cm' | 'in'): BodyProfile | string {
  const age = parseDecimal(d.age);
  const weight = parseDecimal(d.weight);
  const heightCm =
    heightUnit === 'cm'
      ? parseDecimal(d.heightCm)
      : ((parseDecimal(d.heightFt) ?? 0) * 12 + (parseDecimal(d.heightIn) ?? 0)) * CM_PER_IN || null;
  if (!age || age < 13 || age > 100) return 'Enter an age between 13 and 100.';
  if (!heightCm || heightCm < 120 || heightCm > 230) return 'Enter a valid height.';
  if (!weight || weight <= 0) return 'Enter your body weight.';
  const weightKg = toKg(weight, unit);
  if (weightKg < 30 || weightKg > 300) return 'Enter a valid body weight.';
  return { sex: d.sex, age, heightCm, weightKg, activity: d.activity, goal: d.goal };
}

/**
 * Body profile → suggested calorie/macro goals, with manual override.
 * Used by onboarding and the Profile tab.
 */
export function GoalsEditor({
  settings,
  submitLabel,
  onSubmit,
  healthWeight,
}: {
  settings: Settings;
  submitLabel: string;
  onSubmit: (patch: Partial<Settings>) => Promise<void> | void;
  /** Latest weigh-in from Health Connect, offered as a one-tap fill for the weight field. */
  healthWeight?: LatestWeight | null;
}) {
  const { c } = useTheme();
  const { unit, heightUnit } = settings;
  const [draft, setDraft] = useState<Draft>(() => draftFrom(settings.profile, unit));
  const [goals, setGoals] = useState<Record<keyof NutritionGoals, string>>({
    kcal: String(settings.kcalGoal),
    protein: String(settings.proteinGoal),
    carbs: String(settings.carbsGoal),
    fat: String(settings.fatGoal),
  });
  const [error, setError] = useState<string | null>(null);
  // Result of "Calculate from my details", shown between the button and the fields it changes.
  const [suggestion, setSuggestion] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const flags = flagsFromGoal(draft.goal);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setSuggestion(null); // details changed, so the goals below are no longer "updated from your details"
  };

  const calculate = () => {
    const p = toProfile(draft, unit, heightUnit);
    if (typeof p === 'string') return setSuggestion({ ok: false, text: `${p} (in About you, above)` });
    const g = suggestGoals(p);
    setGoals({ kcal: String(g.kcal), protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat) });
    setSuggestion({
      ok: true,
      text: 'Updated the goals below from your details. Adjust any number if you like.',
    });
  };

  const submit = async () => {
    const kcal = parseDecimal(goals.kcal);
    const protein = parseDecimal(goals.protein);
    const carbs = parseDecimal(goals.carbs);
    const fat = parseDecimal(goals.fat);
    if (!kcal || kcal < 800 || kcal > 8000) return setError('Calorie goal should be between 800 and 8000.');
    if (protein == null || carbs == null || fat == null) return setError('Fill in all macro goals.');
    const p = toProfile(draft, unit, heightUnit);
    setError(null);
    setSaving(true);
    try {
      await onSubmit({
        profile: typeof p === 'string' ? settings.profile : p,
        kcalGoal: Math.round(kcal),
        proteinGoal: Math.round(protein),
        carbsGoal: Math.round(carbs),
        fatGoal: Math.round(fat),
      });
    } finally {
      setSaving(false);
    }
  };

  const macroKcal =
    (parseDecimal(goals.protein) ?? 0) * 4 + (parseDecimal(goals.carbs) ?? 0) * 4 + (parseDecimal(goals.fat) ?? 0) * 9;

  return (
    <View style={{ gap: space.md }}>
      <Card>
        <T variant="title">About you</T>
        <T variant="small" muted>
          Optional. Used only to suggest goals; it never leaves your phone.
        </T>
        <Segmented
          options={[
            { label: 'Male', value: 'male' },
            { label: 'Female', value: 'female' },
          ]}
          value={draft.sex}
          onChange={(v) => set('sex', v)}
        />
        <Row gap={space.md}>
          <Field testID="goals-age" label="Age" keyboardType="number-pad" value={draft.age} onChangeText={(v) => set('age', v)} style={{ flex: 1 }} />
          <Field
            testID="goals-weight"
            label={`Weight (${unit})`}
            keyboardType="decimal-pad"
            value={draft.weight}
            onChangeText={(v) => set('weight', v)}
            style={{ flex: 1 }}
          />
        </Row>
        {healthWeight ? (
          <Button
            title={`Use ${formatHealthWeight(healthWeight.kg, healthWeight.time, unit)} from Health Connect`}
            variant="ghost"
            testID="goals-use-health-weight"
            onPress={() => set('weight', formatNumber(fromKg(healthWeight.kg, unit), 1))}
          />
        ) : null}
        {heightUnit === 'cm' ? (
          <Field testID="goals-height-cm" label="Height (cm)" keyboardType="number-pad" value={draft.heightCm} onChangeText={(v) => set('heightCm', v)} />
        ) : (
          <Row gap={space.md}>
            <Field testID="goals-height-ft" label="Height (ft)" keyboardType="number-pad" value={draft.heightFt} onChangeText={(v) => set('heightFt', v)} style={{ flex: 1 }} />
            <Field testID="goals-height-in" label="(in)" keyboardType="number-pad" value={draft.heightIn} onChangeText={(v) => set('heightIn', v)} style={{ flex: 1 }} />
          </Row>
        )}
        <T variant="small" muted weight="600">
          Activity
        </T>
        <View style={{ gap: space.xs }}>
          {ACTIVITIES.map((a) => (
            <Button
              key={a}
              title={ACTIVITY_LABEL[a]}
              variant={draft.activity === a ? 'primary' : 'secondary'}
              selected={draft.activity === a}
              onPress={() => set('activity', a)}
            />
          ))}
        </View>
        <T variant="small" muted weight="600">
          Goal
        </T>
        <Button
          title="Maintain weight"
          testID="goal-maintain"
          icon={<CheckIcon on={draft.goal === 'maintain'} />}
          variant={draft.goal === 'maintain' ? 'primary' : 'secondary'}
          selected={draft.goal === 'maintain'}
          onPress={() => set('goal', 'maintain')}
        />
        <T variant="caption" muted>
          Or pick one or both:
        </T>
        <Row gap={space.sm}>
          <Button
            title="Lose fat"
            testID="goal-lose-fat"
            icon={<CheckIcon on={flags.loseFat} />}
            variant={flags.loseFat ? 'primary' : 'secondary'}
            selected={flags.loseFat}
            onPress={() => set('goal', goalFromFlags(!flags.loseFat, flags.buildMuscle))}
            style={{ flex: 1 }}
          />
          <Button
            title="Build muscle"
            testID="goal-build-muscle"
            icon={<CheckIcon on={flags.buildMuscle} />}
            variant={flags.buildMuscle ? 'primary' : 'secondary'}
            selected={flags.buildMuscle}
            onPress={() => set('goal', goalFromFlags(flags.loseFat, !flags.buildMuscle))}
            style={{ flex: 1 }}
          />
        </Row>
        <T variant="caption" muted testID="goal-note">
          {GOAL_NOTE[draft.goal]}
        </T>
      </Card>

      <Card>
        <T variant="title">Daily goals</T>
        <T variant="small" muted>
          Calculate them from the details above, or type your own.
        </T>
        <Button
          title="Calculate from my details"
          variant="secondary"
          icon={<Ionicons name="calculator-outline" size={18} color={c.text} />}
          onPress={calculate}
        />
        {suggestion ? (
          <T testID="goal-suggestion" variant="small" color={suggestion.ok ? c.success : c.danger}>
            {suggestion.text}
          </T>
        ) : null}
        <Field testID="goals-kcal" label="Calories (kcal)" keyboardType="number-pad" value={goals.kcal} onChangeText={(v) => setGoals((g) => ({ ...g, kcal: v }))} />
        <Row gap={space.md}>
          <Field testID="goals-protein" label="Protein (g)" keyboardType="number-pad" value={goals.protein} onChangeText={(v) => setGoals((g) => ({ ...g, protein: v }))} style={{ flex: 1 }} />
          <Field testID="goals-carbs" label="Carbs (g)" keyboardType="number-pad" value={goals.carbs} onChangeText={(v) => setGoals((g) => ({ ...g, carbs: v }))} style={{ flex: 1 }} />
          <Field testID="goals-fat" label="Fat (g)" keyboardType="number-pad" value={goals.fat} onChangeText={(v) => setGoals((g) => ({ ...g, fat: v }))} style={{ flex: 1 }} />
        </Row>
        <T variant="caption" muted>
          Macros add up to {Math.round(macroKcal)} kcal.
        </T>
      </Card>

      {error ? <T color={c.danger}>{error}</T> : null}
      <Button title={submitLabel} large loading={saving} onPress={submit} />
    </View>
  );
}
