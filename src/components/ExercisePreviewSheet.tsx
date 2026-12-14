import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ExerciseAnimation } from '@/components/ExerciseAnimation';
import { Button, Row, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { figureFor } from '@/data/figures';
import type { ExerciseRow } from '@/db/exercises';
import { youtubeUrl } from '@/lib/exercise';
import { radius, space, useTheme } from '@/theme';

function topCues(ex: ExerciseRow): string[] {
  try {
    const v = JSON.parse(ex.cues);
    return Array.isArray(v) ? v.slice(0, 3).map(String) : [];
  } catch {
    return [];
  }
}

/**
 * A quick look at an exercise from a list (▶ on a picker or library row): the animation, the
 * top cues, and the list's own action (Add / Replace with this). Exercises without an animation
 * yet show the cues and the Watch how button instead.
 */
export function ExercisePreviewSheet({
  exercise,
  actionLabel,
  onAction,
  onOpenPage,
  onClose,
}: {
  exercise: ExerciseRow | null;
  /** "Add", "Replace with this"; none in the library. */
  actionLabel?: string;
  onAction?: () => void;
  onOpenPage: () => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const figure = exercise ? figureFor(exercise.id) : null;
  return (
    <Modal visible={exercise != null} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close preview">
        {exercise ? (
          <Pressable
            style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + space.md }]}
            onPress={() => {}}
            testID="preview-sheet"
          >
            <View style={[styles.grabber, { backgroundColor: c.border }]} />
            <ScrollView contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
              <T variant="title">{exercise.name}</T>
              <T variant="small" muted>
                {MUSCLE_LABEL[exercise.primary_muscle] ?? exercise.primary_muscle} · {EQUIPMENT_LABEL[exercise.equipment] ?? exercise.equipment}
              </T>
              {figure ? <ExerciseAnimation figure={figure} height={190} label={`Animation of ${exercise.name}`} /> : null}
              {topCues(exercise).map((cue, i) => (
                <T key={i}>• {cue}</T>
              ))}
              {!figure ? (
                <Button
                  title="▶ Watch how"
                  variant="secondary"
                  onPress={() =>
                    Linking.openURL(youtubeUrl(exercise.name)).catch(() =>
                      Dialog.alert("Couldn't open YouTube", 'No app on this phone can open the link.'),
                    )
                  }
                  accessibilityLabel={`Watch how to do ${exercise.name} on YouTube`}
                />
              ) : null}
              <Row style={{ marginTop: space.sm }}>
                <Button title="Full page ›" variant="secondary" style={{ flex: 1 }} onPress={onOpenPage} testID="preview-full-page" />
                {actionLabel && onAction ? <Button title={actionLabel} style={{ flex: 1 }} onPress={onAction} testID="preview-action" /> : null}
              </Row>
            </ScrollView>
          </Pressable>
        ) : (
          <View />
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: space.sm,
    maxHeight: '85%',
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: space.sm },
});
