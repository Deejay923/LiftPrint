/** Two progress photos side by side, with the days between them and the weight average at each date. */
import { Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoImage } from '@/components/PhotoImage';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Card, EmptyState, T } from '@/components/ui';
import { listWeighIns, type WeighIn } from '@/db/bodyweight';
import { listPhotos, type ProgressPhoto } from '@/db/progressPhotos';
import { formatDateLabel } from '@/lib/dates';
import { daysApart, defaultPair, poseLabel } from '@/lib/progressPhotos';
import { fromKg } from '@/lib/units';
import { formatWeight, weightTrend } from '@/lib/weight';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

/** The 7-day average weight ending on `date`, when there are enough weigh-ins around it. */
function averageOn(weighIns: readonly WeighIn[], date: string): number | null {
  const t = weightTrend(weighIns, date);
  return t.kind === 'ok' ? t.currentAvgKg : null;
}

export default function Compare() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  const [weighIns, setWeighIns] = useState<WeighIn[]>([]);
  const [leftId, setLeftId] = useState<string | null>(null);
  const [rightId, setRightId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([listPhotos(db), listWeighIns(db)]).then(([p, w]) => {
      if (!alive) return;
      const asc = [...p].reverse();
      setPhotos(asc);
      setWeighIns(w);
      const pair = defaultPair(asc);
      if (pair) {
        setLeftId(pair[0].id);
        setRightId(pair[1].id);
      }
    });
    return () => {
      alive = false;
    };
  }, [db]);

  const left = photos?.find((p) => p.id === leftId) ?? null;
  const right = photos?.find((p) => p.id === rightId) ?? null;
  const half = Math.floor((width - space.lg * 2 - space.sm) / 2);
  const unit = settings.unit;

  const weights = useMemo(() => {
    if (!left || !right) return null;
    const a = averageOn(weighIns, left.date);
    const b = averageOn(weighIns, right.date);
    if (a == null || b == null) return null;
    const d = Math.round((fromKg(b, unit) - fromKg(a, unit)) * 10) / 10;
    return { a, b, delta: d === 0 ? 'No change' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)} ${unit}` };
  }, [left, right, weighIns, unit]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Compare photos" />
      {photos == null ? null : photos.length < 2 ? (
        <EmptyState title="Add one more photo" message="Compare needs at least two photos." />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 }}>
          <View style={{ flexDirection: 'row', gap: space.sm }} testID="compare-pair">
            {[left, right].map((p, i) => (
              <View key={i} style={{ width: half, gap: space.xs }}>
                {p ? (
                  <>
                    <PhotoImage file={p.file} compact testID={`compare-${i === 0 ? 'left' : 'right'}`} style={{ width: half, height: Math.round(half * 1.33) }} />
                    <T weight="600" testID={`compare-date-${i === 0 ? 'left' : 'right'}`}>
                      {formatDateLabel(p.date)}
                    </T>
                    {poseLabel(p.pose) ? (
                      <T variant="caption" muted>
                        {poseLabel(p.pose)}
                      </T>
                    ) : null}
                  </>
                ) : null}
              </View>
            ))}
          </View>
          {left && right ? (
            <Card testID="compare-summary">
              <T weight="600">{daysApart(left.date, right.date)}</T>
              {weights ? (
                <T variant="small" muted testID="compare-weights">
                  7-day average weight: {formatWeight(weights.a, unit)} → {formatWeight(weights.b, unit)} ({weights.delta})
                </T>
              ) : (
                <T variant="small" muted>
                  No weight average to show for these dates (it needs a few weigh-ins around each).
                </T>
              )}
            </Card>
          ) : null}
          <Strip title="LEFT" photos={photos} selected={leftId} onPick={setLeftId} />
          <Strip title="RIGHT" photos={photos} selected={rightId} onPick={setRightId} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Strip({
  title,
  photos,
  selected,
  onPick,
}: {
  title: string;
  photos: readonly ProgressPhoto[];
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <T variant="small" muted weight="600">
        {title}
      </T>
      <FlatList
        horizontal
        data={photos}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.sm }}
        renderItem={({ item: p }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: p.id === selected }}
            accessibilityLabel={`${title.toLowerCase()}: ${formatDateLabel(p.date)}${poseLabel(p.pose) ? `, ${poseLabel(p.pose)}` : ''}`}
            testID={`compare-pick-${title.toLowerCase()}-${p.id}`}
            onPress={() => onPick(p.id)}
            style={{ width: 64, gap: 2, opacity: p.id === selected ? 1 : 0.6 }}
          >
            <PhotoImage
              file={p.file}
              compact
              style={{ width: 64, height: 84, borderWidth: 2, borderColor: p.id === selected ? c.accent : 'transparent' }}
            />
            <T variant="caption" numberOfLines={1} center>
              {formatDateLabel(p.date)}
            </T>
          </Pressable>
        )}
      />
    </View>
  );
}
