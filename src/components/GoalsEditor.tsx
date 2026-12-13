import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Field, Row, Segmented, T } from '@/components/ui';
import type { Settings } from '@/db/settings';
import {
  ACTIVITY_LABEL,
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
}: {
  settings: Settings;
  submitLabel: string;
  onSubmit: (patch: Partial<Settings>) => Promise<void> | void;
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
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const calculate = () => {
    const p = toProfile(draft, unit, heightUnit);
    if (typeof p === 'string') return setError(p);
    setError(null);
    const g = suggestGoals(p);
    setGoals({ kcal: String(g.kcal), protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat) });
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
          <Field label="Age" keyboardType="number-pad" value={draft.age} onChangeText={(v) => set('age', v)} style={{ flex: 1 }} />
          <Field
            label={`Weight (${unit})`}
            keyboardType="decimal-pad"
            value={draft.weight}
            onChangeText={(v) => set('weight', v)}
            style={{ flex: 1 }}
          />
        </Row>
        {heightUnit === 'cm' ? (
          <Field label="Height (cm)" keyboardType="number-pad" value={draft.heightCm} onChangeText={(v) => set('heightCm', v)} />
        ) : (
          <Row gap={space.md}>
            <Field label="Height (ft)" keyboardType="number-pad" value={draft.heightFt} onChangeText={(v) => set('heightFt', v)} style={{ flex: 1 }} />
            <Field label="(in)" keyboardType="number-pad" value={draft.heightIn} onChangeText={(v) => set('heightIn', v)} style={{ flex: 1 }} />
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
              onPress={() => set('activity', a)}
            />
          ))}
        </View>
        <T variant="small" muted weight="600">
          Goal
        </T>
        <Segmented
          options={[
            { label: 'Lose fat', value: 'lose' },
            { label: 'Maintain', value: 'maintain' },
            { label: 'Build', value: 'gain' },
          ]}
          value={draft.goal}
          onChange={(v) => set('goal', v)}
        />
        <Button title="Suggest my goals" variant="secondary" onPress={calculate} />
      </Card>

      <Card>
        <T variant="title">Daily goals</T>
        <Field label="Calories (kcal)" keyboardType="number-pad" value={goals.kcal} onChangeText={(v) => setGoals((g) => ({ ...g, kcal: v }))} />
        <Row gap={space.md}>
          <Field label="Protein (g)" keyboardType="number-pad" value={goals.protein} onChangeText={(v) => setGoals((g) => ({ ...g, protein: v }))} style={{ flex: 1 }} />
          <Field label="Carbs (g)" keyboardType="number-pad" value={goals.carbs} onChangeText={(v) => setGoals((g) => ({ ...g, carbs: v }))} style={{ flex: 1 }} />
          <Field label="Fat (g)" keyboardType="number-pad" value={goals.fat} onChangeText={(v) => setGoals((g) => ({ ...g, fat: v }))} style={{ flex: 1 }} />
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
