import { ActiveKcalNote } from '@/components/ActiveKcalNote';
import { T } from '@/components/ui';
import { formatMetric, isReading, type HealthMetric, type MetricOnDay } from '@/lib/healthCards';
import type { WeightUnit } from '@/lib/units';

/**
 * One metric's number for the chosen day, how old a reading is and the 7-day average: the body of a
 * Health card and the top of a metric screen. `day` is null while the day loads (keeps the height).
 */
export function MetricReadout({
  metric,
  day,
  unit,
  size,
  valueTestID,
  ageTestID,
}: {
  metric: HealthMetric;
  day: MetricOnDay | null;
  unit: WeightUnit;
  size: 'heading' | 'display' | 'number';
  valueTestID: string;
  ageTestID?: string;
}) {
  return (
    <>
      {!day ? (
        <T variant={size}> </T>
      ) : day.value == null ? (
        <T muted testID={valueTestID}>
          {isReading(metric) ? 'No readings yet' : 'No data this day'}
        </T>
      ) : (
        // Active calories are for interest only, so they never look like a headline number.
        <T variant={size} fit num muted={metric === 'active_kcal'} testID={valueTestID}>
          {formatMetric(metric, day.value, unit)}
        </T>
      )}
      {day?.age ? (
        <T variant="small" muted testID={ageTestID}>
          {day.age}
        </T>
      ) : null}
      {day?.average != null ? (
        <T variant="small" muted>
          7-day average {formatMetric(metric, day.average, unit)}
        </T>
      ) : null}
      {metric === 'active_kcal' ? <ActiveKcalNote /> : null}
    </>
  );
}
