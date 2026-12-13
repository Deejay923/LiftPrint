import { useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Button, T } from '@/components/ui';
import { radius, space, useTheme } from '@/theme';

export interface DialogButton {
  text: string;
  /** 'cancel' is the quiet option (also what the back button / backdrop does); 'destructive' is red. */
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
}

let nextId = 1;
let queue: DialogRequest[] = [];
const listeners = new Set<() => void>();

function emit(next: DialogRequest[]) {
  queue = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const push = (req: DialogRequest) => emit([...queue, req]);
const shift = () => emit(queue.slice(1));

/**
 * Themed replacement for React Native's Alert.alert, with the same call shape.
 * Needs <DialogHost /> mounted once near the root. Dialogs opened while one is showing
 * (e.g. from a button's onPress) queue up and appear after it closes.
 */
export const Dialog = {
  alert(title: string, message?: string, buttons?: DialogButton[]) {
    push({ id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
  },
};

/** For tests: drop anything left showing. */
export function resetDialogs() {
  emit([]);
}

export function DialogHost() {
  const { c } = useTheme();
  const current = useSyncExternalStore(subscribe, () => queue[0]);

  const press = (b?: DialogButton) => {
    shift();
    void b?.onPress?.();
  };
  // Back button and backdrop act like the cancel button, or do nothing if there isn't one
  // (a destructive choice should never happen by accident).
  const cancelButton = current?.buttons.find((b) => b.style === 'cancel');
  const dismissable = !!cancelButton || current?.buttons.length === 1;
  const dismiss = () => {
    if (dismissable) press(cancelButton ?? current?.buttons[0]);
  };

  // Stacked when there are three choices, side by side otherwise (cancel on the left).
  const stacked = (current?.buttons.length ?? 0) > 2;
  const ordered = current
    ? stacked
      ? current.buttons
      : [...current.buttons].sort((a, b) => Number(b.style === 'cancel') - Number(a.style === 'cancel'))
    : [];

  return (
    <Modal
      visible={!!current}
      transparent
      animationType="fade"
      onRequestClose={dismiss}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {current ? (
        <Pressable style={styles.backdrop} onPress={dismiss} accessibilityLabel={dismissable ? 'Close dialog' : undefined}>
          <Pressable
            key={current.id}
            testID="dialog"
            accessibilityViewIsModal
            style={[styles.dialog, { backgroundColor: c.surface, borderColor: c.border }]}
            onPress={() => {}}
          >
            <T variant="title" testID="dialog-title">
              {current.title}
            </T>
            {current.message ? (
              <T muted testID="dialog-message">
                {current.message}
              </T>
            ) : null}
            <View style={stacked ? { gap: space.sm } : styles.row}>
              {ordered.map((b) => (
                <Button
                  key={b.text}
                  title={b.text}
                  testID={`dialog-${b.style ?? 'default'}`}
                  variant={b.style === 'cancel' ? 'secondary' : b.style === 'destructive' ? 'danger' : 'primary'}
                  onPress={() => press(b)}
                  style={stacked ? undefined : { flex: 1 }}
                />
              ))}
            </View>
          </Pressable>
        </Pressable>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center' },
  dialog: {
    margin: space.lg,
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: 'row', gap: space.sm },
});
