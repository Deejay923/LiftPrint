import { KeyboardAvoidingView, Modal, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RepRangePicker } from '@/components/RepRangePicker';
import { Button, T } from '@/components/ui';
import { radius, space, useTheme } from '@/theme';

/**
 * Bottom sheet around RepRangePicker, for one exercise. Used by the routine builder and the
 * active workout (where it changes only the sets not yet ticked).
 */
export function RepRangeSheet({
  visible,
  title,
  note,
  min,
  max,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  note?: string;
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {visible ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close rep range">
            <Pressable
              testID="rep-range-sheet"
              style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + space.lg }]}
              onPress={() => {}}
            >
              <T variant="title">{title}</T>
              {note ? (
                <T variant="small" muted>
                  {note}
                </T>
              ) : null}
              <RepRangePicker min={min} max={max} onChange={onChange} />
              <Button title="Done" onPress={onClose} testID="rep-range-done" />
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
    gap: space.md,
  },
});
