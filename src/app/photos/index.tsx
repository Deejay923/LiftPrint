/** All progress photos, newest first, as a grid. */
import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoImage } from '@/components/PhotoImage';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, EmptyState, Row, T } from '@/components/ui';
import { listPhotos, type ProgressPhoto } from '@/db/progressPhotos';
import { useAddProgressPhoto } from '@/hooks/useAddProgressPhoto';
import { formatDateLabel } from '@/lib/dates';
import { PHOTO_PRIVACY_NOTE, poseLabel } from '@/lib/progressPhotos';
import { photoEvents } from '@/state/photoEvents';
import { space, useTheme } from '@/theme';

const COLUMNS = 3;

export default function Photos() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  const { add, sheets, busy } = useAddProgressPhoto();

  const load = useCallback(async () => setPhotos(await listPhotos(db)), [db]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => photoEvents.subscribe(() => void load()), [load]);

  const gap = space.sm;
  const cell = Math.floor((width - space.lg * 2 - gap * (COLUMNS - 1)) / COLUMNS);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        title="Progress photos"
        right={
          <Row gap={0}>
            {(photos?.length ?? 0) >= 2 ? (
              <Button title="Compare" variant="ghost" onPress={() => router.push('/photos/compare' as Href)} testID="photos-compare" />
            ) : null}
            <Button title="Add" variant="ghost" loading={busy} onPress={add} testID="photos-add" />
          </Row>
        }
      />
      <FlatList
        data={photos ?? []}
        key={COLUMNS}
        numColumns={COLUMNS}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={{ gap }}
        contentContainerStyle={{ padding: space.lg, gap, paddingBottom: space.xxl * 2 }}
        ListHeaderComponent={
          <T variant="caption" muted style={{ marginBottom: space.sm }}>
            {PHOTO_PRIVACY_NOTE}
          </T>
        }
        ListEmptyComponent={
          photos == null ? undefined : <EmptyState title="No photos yet" message="Add a photo to compare how you look over time." />
        }
        renderItem={({ item: p }) => (
          <Pressable
            style={{ width: cell, gap: 2 }}
            accessibilityRole="button"
            accessibilityLabel={`Photo from ${formatDateLabel(p.date)}${poseLabel(p.pose) ? `, ${poseLabel(p.pose)}` : ''}`}
            testID={`photo-${p.id}`}
            onPress={() => router.push({ pathname: '/photos/[id]', params: { id: p.id } })}
          >
            <PhotoImage file={p.file} compact style={{ width: cell, height: Math.round(cell * 1.33) }} />
            <View>
              <T variant="caption" numberOfLines={1}>
                {formatDateLabel(p.date)}
              </T>
              {poseLabel(p.pose) ? (
                <T variant="caption" muted>
                  {poseLabel(p.pose)}
                </T>
              ) : null}
            </View>
          </Pressable>
        )}
      />
      {sheets}
    </SafeAreaView>
  );
}
