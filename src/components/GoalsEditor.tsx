import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ExperiencePicker } from '@/components/ExperiencePicker';
import { formatHealthWeight } from '@/components/HealthCard';
import { Button, Card, Field, Row, Segmented, T } from '@/components/ui';
import type { Settings } from '@/db/settings';
import type { LatestWeight } from '@/health/healthConnect';
import {
  ACTIVITY_LABEL,
  closestPace,
  fastPaceNote,
  flagsFromGoal,
  goalDate,
  goalFromFlags,
  GOAL_NOTE,
  GOAL_PROTEIN_PER_KG,
  paceRows,
  recompNote,
  proteinWeightKg,
  suggestGoals,
  tdee,
  type ActivityLevel,
  type BodyProfile,
  type Experience,
  type GoalType,
  type NutritionGoals,
  type PaceRow,
} from '@/lib/tdee';
import { CM_PER_IN, formatNumber, fromKg, parseDecimal, toKg, type WeightUnit } from '@/lib/units';
import { radius, space, useTheme } from '@/theme';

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

/**
 * Maintenance plus, for lose/gain, a table of paces to pick from (calories and % of maintenance),
 * with the floor and fast-pace warnings spelled out.
 */
function PaceCard({
  profile,
  unit,
  experience,
  selectedKey,
  onPick,
  goalWeight,
  onGoalWeight,
}: {
  profile: BodyProfile;
  unit: WeightUnit;
  experience: Experience | null;
  selectedKey: string | null;
  onPick: (row: PaceRow) => void;
  goalWeight: string;
  onGoalWeight: (t: string) => void;
}) {
  const { c } = useTheme();
  const maintenance = Math.round(tdee(profile) / 5) * 5;
  const rows = paceRows(profile, unit);
  const selected = rows.find((r) => r.option.key === selectedKey) ?? null;
  const perWeek = (kg: number) => `${formatNumber(Math.abs(fromKg(kg, unit)), 2)} ${unit}/wk`;
  const gw = parseDecimal(goalWeight);
  const eta = selected && gw ? goalDate(profile.weightKg, toKg(gw, unit), selected.realKgPerWeek) : null;

  return (
    <Card>
      <T variant="title" testID="maintenance">
        Maintenance: {maintenance.toLocaleString()} kcal/day
      </T>
      <T variant="caption" muted>
        Assumes: {ACTIVITY_LABEL[profile.activity].toLowerCase()}.
      </T>
      {profile.goal === 'recomp' ? (
        <T variant="small" muted>
          Recomp uses a fixed small deficit (about 250 kcal), so there&apos;s no pace to pick.
        </T>
      ) : null}
      {rows.length > 0 ? (
        <>
          <T variant="small" muted weight="600">
            {profile.goal === 'lose' ? 'How fast to lose' : 'How fast to gain'}
          </T>
          <View style={{ gap: space.xs }}>
            {rows.map((r) => {
              const on = r.option.key === selectedKey;
              return (
                <Pressable
                  key={r.option.key}
                  onPress={() => onPick(r)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  testID={`pace-${r.option.key}`}
                  style={[styles.paceRow, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentSoft : 'transparent' }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                    <T weight={on ? '700' : '500'}>
                      {r.option.label}: {formatNumber(r.option.amount, 2)} {unit}/wk
                    </T>
                    <T weight={on ? '700' : '500'}>
                      {r.kcal.toLocaleString()} kcal ({r.pct}%)
                    </T>
                  </View>
                  {r.capped ? (
                    <T variant="caption" color={c.warning}>
                      Capped at {r.kcal.toLocaleString()} kcal, the lowest this app suggests ≈ {perWeek(r.realKgPerWeek)}
                    </T>
                  ) : null}
                  {r.fast ? (
                    <T variant="caption" color={c.warning}>
                      {fastPaceNote(experience)}
                    </T>
                  ) : null}
                  {r.option.flag ? (
                    <T variant="caption" color={c.warning}>
                      {r.option.flag}
                    </T>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <Field
            testID="goals-goal-weight"
            label={`Goal weight (${unit}, optional)`}
            keyboardType="decimal-pad"
            value={goalWeight}
            onChangeText={onGoalWeight}
          />
          {eta && selected ? (
            <T variant="small" testID="goal-eta">
              At {perWeek(selected.realKgPerWeek)} you&apos;d reach {goalWeight} {unit} around{' '}
              {eta.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: eta.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}. An estimate, not a promise.
            </T>
          ) : null}
          <T variant="caption" muted>
            These are estimates. Maintenance is a formula guess (±10–15%), and weight loss slows as you get lighter.
            Weigh in a few times a week and adjust after 2–3 weeks. Calories from exercise aren&apos;t added to your budget.
          </T>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  paceRow: { borderWidth: 1, borderRadius: radius.md, padding: space.sm, gap: 2 },
});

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
  // Onboarding starts blank: the defaults aren't a suggestion for this person, and nothing is
  // saved before Start, so showing them made reopening look like the numbers had changed.
  const onboarding = !settings.onboarded;
  const saved = (n: number) => (onboarding ? '' : String(n));
  const [goals, setGoals] = useState<Record<keyof NutritionGoals, string>>({
    kcal: saved(settings.kcalGoal),
    protein: saved(settings.proteinGoal),
    carbs: saved(settings.carbsGoal),
    fat: saved(settings.fatGoal),
  });
  const [error, setError] = useState<string | null>(null);
  // Result of "Calculate from my details", shown between the button and the fields it changes.
  const [suggestion, setSuggestion] = useState<{ ok: boolean; text: string; stale?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pace, setPace] = useState<number | null>(settings.goalPaceKgPerWeek);
  // Experience is also editable in Profile → Workout defaults while this editor is open, so
  // follow the saved value until the user picks here, and only save it when they did.
  const [pickedExperience, setExperience] = useState<Experience | null | undefined>(undefined);
  const experience = pickedExperience === undefined ? settings.experience : pickedExperience;
  const [goalWeight, setGoalWeight] = useState(
    settings.goalWeightKg != null ? formatNumber(fromKg(settings.goalWeightKg, unit), 1) : '',
  );

  const flags = flagsFromGoal(draft.goal);
  const profile = toProfile(draft, unit, heightUnit);
  const valid = typeof profile === 'string' ? null : profile;
  const selectedPace = closestPace(draft.goal, unit, pace);
  const paceKg = selectedPace?.kgPerWeek ?? null;

  const applySuggestion = (p: BodyProfile, kgPerWeek: number | null) => {
    const gw = parseDecimal(goalWeight);
    const goalKg = gw && gw > 0 ? toKg(gw, unit) : null;
    const g = suggestGoals(p, kgPerWeek, goalKg);
    setGoals({ kcal: String(g.kcal), protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat) });
    setSuggestion({
      ok: true,
      text: `Updated the goals below from your details. ${proteinMath(p, goalKg, unit)} Adjust any number if you like.`,
    });
  };

  const pickPace = (row: PaceRow) => {
    setPace(row.option.kgPerWeek);
    if (valid) applySuggestion(valid, row.option.kgPerWeek);
  };

  // Details changed, so the goals below are no longer "updated from your details". Onboarding
  // says so: the calculated numbers are still in the fields and look current.
  const outdate = () =>
    setSuggestion((s) =>
      onboarding && (s?.ok || s?.stale)
        ? { ok: false, stale: true, text: 'Your details changed: tap Calculate again.' }
        : null,
    );

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    outdate();
  };

  const calculate = () => {
    if (typeof profile === 'string') return setSuggestion({ ok: false, text: `${profile} (in About you, above)` });
    applySuggestion(profile, paceKg);
  };

  const submit = async () => {
    const kcal = parseDecimal(goals.kcal);
    const protein = parseDecimal(goals.protein);
    const carbs = parseDecimal(goals.carbs);
    const fat = parseDecimal(goals.fat);
    if (Object.values(goals).every((v) => !v.trim())) return setError('Tap Calculate, or type your own goals first.');
    if (!kcal || kcal < 800 || kcal > 8000) return setError('Calorie goal should be between 800 and 8000.');
    if (protein == null || carbs == null || fat == null) return setError('Fill in all macro goals.');
    const gw = parseDecimal(goalWeight);
    setError(null);
    setSaving(true);
    try {
      await onSubmit({
        profile: valid ?? settings.profile,
        goalPaceKgPerWeek: paceKg,
        goalWeightKg: gw && gw > 0 ? toKg(gw, unit) : null,
        ...(pickedExperience !== undefined ? { experience: pickedExperience } : {}),
        gainPaceNotice: false,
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
          Optional. Used only to suggest goals; LiftPrint never sends it anywhere.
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
          How long have you been lifting?
        </T>
        <ExperiencePicker value={experience} onChange={setExperience} />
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
          {draft.goal === 'recomp' ? recompNote(experience) : GOAL_NOTE[draft.goal]}
        </T>
      </Card>

      {valid ? (
        <PaceCard
          profile={valid}
          unit={unit}
          experience={experience}
          selectedKey={selectedPace?.key ?? null}
          onPick={pickPace}
          goalWeight={goalWeight}
          onGoalWeight={(t) => {
            setGoalWeight(t);
            outdate(); // the protein suggestion depends on it
          }}
        />
      ) : draft.goal === 'lose' || draft.goal === 'gain' ? (
        <Card>
          <T variant="small" muted>
            Fill in About you to see your maintenance calories and pick a pace.
          </T>
        </Card>
      ) : null}

      <Card>
        <T variant="title">Daily goals</T>
        <T variant="small" muted>
          {onboarding ? 'Tap Calculate, or type your own.' : 'Calculate them from the details above, or type your own.'}
        </T>
        <Button
          title="Calculate from my details"
          variant="secondary"
          icon={<Ionicons name="calculator-outline" size={18} color={c.text} />}
          onPress={calculate}
        />
        {suggestion ? (
          <T testID="goal-suggestion" variant="small" color={suggestion.ok ? c.success : suggestion.stale ? c.warning : c.danger}>
            {suggestion.text}
          </T>
        ) : null}
        <Field testID="goals-kcal" label="Calories (kcal)" keyboardType="number-pad" value={goals.kcal} onChangeText={(v) => setGoals((g) => ({ ...g, kcal: v }))} />
        <Row gap={space.md}>
          <Field testID="goals-protein" label="Protein (g)" keyboardType="number-pad" value={goals.protein} onChangeText={(v) => setGoals((g) => ({ ...g, protein: v }))} style={{ flex: 1 }} />
          <Field testID="goals-carbs" label="Carbs (g)" keyboardType="number-pad" value={goals.carbs} onChangeText={(v) => setGoals((g) => ({ ...g, carbs: v }))} style={{ flex: 1 }} />
          <Field testID="goals-fat" label="Fat (g)" keyboardType="number-pad" value={goals.fat} onChangeText={(v) => setGoals((g) => ({ ...g, fat: v }))} style={{ flex: 1 }} />
        </Row>
        {macroKcal > 0 ? (
          <T variant="caption" muted>
            Macros add up to {Math.round(macroKcal)} kcal.
          </T>
        ) : null}
      </Card>

      {error ? <T color={c.danger}>{error}</T> : null}
      <Button title={submitLabel} large loading={saving} onPress={submit} />
    </View>
  );
}

/**
 * "Protein: 0.7 g per lb of 176 lb (your weight)." The ratio depends on the goal (GOAL_PROTEIN_PER_KG),
 * and the weight can be your goal weight or a BMI-capped one (proteinWeightKg), so say which.
 */
export function proteinMath(p: BodyProfile, goalKg: number | null, unit: WeightUnit): string {
  const basis = proteinWeightKg(p, goalKg);
  const perUnit = GOAL_PROTEIN_PER_KG[p.goal] / fromKg(1, unit);
  const ratio = `${formatNumber(perUnit, 1)} g per ${unit}`;
  const of = `${formatNumber(fromKg(basis, unit), 0)} ${unit}`;
  if (basis >= p.weightKg) return `Protein: ${ratio} of ${of} (your weight).`;
  const which = goalKg != null && goalKg < p.weightKg ? 'your goal weight' : 'a healthy weight for your height';
  return `Protein: ${ratio} of ${of} (${which}), not your current weight: extra body fat doesn't need extra protein.`;
}
