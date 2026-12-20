import { View } from 'react-native';

import { T } from '@/components/ui';
import { formatSleep } from '@/lib/health';
import type { SleepNight, StageKind } from '@/lib/sleepStages';
import { radius, space, useTheme } from '@/theme';

const LABEL: Record<StageKind, string> = { deep: 'Deep', light: 'Light', rem: 'REM', awake: 'Awake' };
const ORDER: StageKind[] = ['deep', 'light', 'rem', 'awake'];
const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** One night as a stage bar (deep / light / REM / awake in time order), with bed and wake times and stage totals. */
export function SleepStagesBar({ night }: { night: SleepNight }) {
  const { c } = useTheme();
  const color: Record<StageKind, string> = { deep: c.accent, light: c.accentSoft, rem: c.highlight, awake: c.surfaceAlt };
  const span = Math.max(1, night.end - night.start);
  return (
    <View style={{ gap: space.sm }} testID="sleep-stages">
      <T variant="small" muted>
        Bed {clock(night.start)} · Up {clock(night.end)}
      </T>
      {night.staged ? (
        <>
          <View style={{ height: 28, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: c.surfaceAlt }} accessibilityLabel="Sleep stages through the night" accessible>
            {night.segments.map((s, i) => (
              <View
                key={i}
                style={{ position: 'absolute', top: 0, bottom: 0, left: `${((s.start - night.start) / span) * 100}%`, width: `${((s.end - s.start) / span) * 100}%`, backgroundColor: color[s.kind] }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            {ORDER.filter((k) => night.minutes[k]).map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color[k] }} />
                <T variant="small">
                  {LABEL[k]} {formatSleep(night.minutes[k]!)}
                </T>
              </View>
            ))}
          </View>
        </>
      ) : (
        <T variant="small" muted>
          Your sleep app didn&apos;t record stages for this night.
        </T>
      )}
    </View>
  );
}
