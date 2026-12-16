import { Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Row, T } from '@/components/ui';
import { METRIC_TITLE, type HealthMetric } from '@/lib/healthCards';
import { radius, space, touch, useTheme } from '@/theme';

/** A switch per metric the user has data for. Off hides it on Health and on Progress. */
export function EditCardsSheet({
  visible,
  metrics,
  hidden,
  onChange,
  onClose,
}: {
  visible: boolean;
  metrics: readonly HealthMetric[];
  hidden: readonly HealthMetric[];
  onChange: (hidden: HealthMetric[]) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }} onPress={onClose} accessibilityLabel="Close card list">
        <Pressable
          onPress={() => {}}
          style={{
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: 1,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            maxHeight: '80%',
            paddingBottom: insets.bottom + space.md,
          }}
          testID="edit-cards-sheet"
        >
          <View style={{ padding: space.lg, gap: space.xs }}>
            <T variant="title">Edit cards</T>
            <T variant="small" muted>
              A card you turn off is hidden here and its chart is hidden on Progress. Nothing is deleted.
            </T>
          </View>
          <ScrollView>
            {metrics.map((m) => (
              <Row key={m} style={{ justifyContent: 'space-between', paddingHorizontal: space.lg, minHeight: touch.min }}>
                <T style={{ flex: 1 }}>{METRIC_TITLE[m]}</T>
                <Switch
                  testID={`card-switch-${m}`}
                  accessibilityLabel={`Show ${METRIC_TITLE[m]}`}
                  value={!hidden.includes(m)}
                  onValueChange={(show) => onChange(show ? hidden.filter((h) => h !== m) : [...hidden, m])}
                  trackColor={{ false: c.surfaceAlt, true: c.accent }}
                  thumbColor={c.surface}
                />
              </Row>
            ))}
          </ScrollView>
          <Button title="Done" variant="ghost" onPress={onClose} testID="edit-cards-done" />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
