import { router } from 'expo-router';
import { useState } from 'react';

import { Dialog } from '@/components/Dialog';
import { PromptSheet } from '@/components/Sheet';
import { Button, Card, Row, T } from '@/components/ui';
import { displayWaist, parseWaistInput, waistError, waistUnitFor, type Waist } from '@/db/bodymeasurements';
import type { WeighIn } from '@/db/bodyweight';
import { formatWeight, trendLine, type WeightTrend } from '@/lib/weight';
import { fromKg, toKg, type WeightUnit } from '@/lib/units';

/** Parses a typed weight in `unit`; null when it isn't a plausible body weight. */
export function parseWeightInput(text: string, unit: WeightUnit): number | null {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  const kg = toKg(n, unit);
  return kg >= 20 && kg <= 500 ? n : null;
}

export function weightError(text: string, unit: WeightUnit): string | null {
  return parseWeightInput(text, unit) == null ? `Enter your weight in ${unit}, like ${unit === 'kg' ? '82.4' : '181.5'}.` : null;
}

/** What the edit box starts with: what was typed, in this unit, else the stored kg converted. */
export function editValue(w: WeighIn, unit: WeightUnit): number {
  return w.weight_input != null && w.input_unit === unit ? w.weight_input : Math.round(fromKg(w.weight_kg, unit) * 10) / 10;
}

/**
 * Today's weigh-in, the weekly trend with the direction against your goal, and the way into the full
 * history. The scale note lives in the Progress weight section, not on Today.
 */
export function WeighInCard({
  today,
  waist = null,
  trend,
  direction = null,
  unit,
  onSave,
}: {
  today: WeighIn | null;
  /** Today's waist, if one was entered. */
  waist?: Waist | null;
  trend: WeightTrend;
  /** The weekly score's direction line ("On track"), shown after the trend; null without a profile. */
  direction?: string | null;
  unit: WeightUnit;
  /** `waist` is what was typed in the waist unit (cm for kg, in for lb), or null when the field is empty (no waist today). */
  onSave: (kg: number, input: number, waist: number | null) => void | Promise<void>;
}) {
  const waistUnit = waistUnitFor(unit);
  const [asking, setAsking] = useState(false);
  const shown =
    today == null
      ? null
      : today.weight_input != null && today.input_unit === unit
        ? `${today.weight_input} ${unit}`
        : formatWeight(today.weight_kg, unit);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="small" muted weight="600">
          WEIGHT
        </T>
        <Button title="History" variant="ghost" onPress={() => router.push('/weight')} testID="weighin-history" />
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant={shown ? 'display' : 'title'} fit num style={{ flexShrink: 1 }} testID="weighin-today">
          {shown ?? 'Not logged today'}
        </T>
        <Button
          title={today ? 'Edit' : 'Log weight'}
          variant={today ? 'secondary' : 'primary'}
          onPress={() => setAsking(true)}
          testID="weighin-log"
        />
      </Row>
      <T variant="small" muted testID="weighin-trend">
        {trendLine(trend, unit)}
      </T>
      {/* With no trend there's no direction either, and "Not enough weigh-ins" is already said. */}
      {direction && trend.kind === 'ok' ? (
        <T variant="small" testID="weighin-direction">
          {direction}
        </T>
      ) : null}
      {waist ? (
        <T variant="small" muted testID="weighin-waist">
          Waist {displayWaist(waist, waistUnit)} {waistUnit}
        </T>
      ) : null}
      <PromptSheet
        visible={asking}
        title="Weight today"
        message={`In ${unit}.`}
        initial={today ? String(editValue(today, unit)) : ''}
        keyboardType="decimal-pad"
        placeholder={unit === 'kg' ? '82.4' : '181.5'}
        validate={(t) => weightError(t, unit)}
        extra={{
          label: `Waist (optional), in ${waistUnit}`,
          initial: waist ? String(displayWaist(waist, waistUnit)) : '',
          placeholder: waistUnit === 'cm' ? '85' : '33.5',
          keyboardType: 'decimal-pad',
          validate: (t) => waistError(t, waistUnit),
        }}
        onSubmit={(t, w) => {
          const input = parseWeightInput(t, unit)!;
          void Promise.resolve()
            .then(() => onSave(toKg(input, unit), input, parseWaistInput(w, waistUnit)))
            .catch((e: unknown) => Dialog.alert("Couldn't save the weight", e instanceof Error ? e.message : String(e)));
        }}
        onClose={() => setAsking(false)}
      />
    </Card>
  );
}
