import { useState, useSyncExternalStore } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';

import { Button, Field, T } from '@/components/ui';
import { logError } from '@/lib/errorLog';
import { radius, space, useTheme } from '@/theme';

export interface DialogButton {
  text: string;
  /** 'cancel' is the quiet option (also what the back button / backdrop does); 'destructive' is red. */
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

export interface PromptOptions {
  message?: string;
  initial?: string;
  placeholder?: string;
  submitLabel?: string;
  /** Returns an error message, or null when the text is acceptable. */
  validate?: (text: string) => string | null;
  onSubmit: (text: string) => void | Promise<void>;
}

interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
  prompt?: PromptOptions;
}

const FAILURE_TITLE = /^(couldn[’']t|something went wrong)|failed$/i;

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
    // Every "Couldn't …" and "… failed" message goes in the log that feedback sends.
    if (FAILURE_TITLE.test(title)) logError(title, message);
    push({ id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
  },
  /** One text field with Cancel and a submit button; queues like alert. */
  prompt(title: string, options: PromptOptions) {
    push({ id: nextId++, title, message: options.message, buttons: [{ text: 'Cancel', style: 'cancel' }], prompt: options });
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
      {current?.prompt ? (
        <PromptBody key={current.id} title={current.title} options={current.prompt} onDone={shift} />
      ) : current ? (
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

function PromptBody({ title, options, onDone }: { title: string; options: PromptOptions; onDone: () => void }) {
  const { c } = useTheme();
  const [text, setText] = useState(options.initial ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const e = options.validate?.(text) ?? null;
    if (e) return setError(e);
    onDone();
    void options.onSubmit(text);
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Pressable style={styles.backdrop} onPress={onDone} accessibilityLabel="Close dialog">
        <Pressable testID="dialog" accessibilityViewIsModal style={[styles.dialog, { backgroundColor: c.surface, borderColor: c.border }]} onPress={() => {}}>
          <T variant="title" testID="dialog-title">
            {title}
          </T>
          {options.message ? (
            <T muted testID="dialog-message">
              {options.message}
            </T>
          ) : null}
          <Field
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            autoFocus
            placeholder={options.placeholder}
            error={error}
            accessibilityLabel={title}
            testID="dialog-input"
            onSubmitEditing={submit}
          />
          <View style={styles.row}>
            <Button title="Cancel" variant="secondary" testID="dialog-cancel" onPress={onDone} style={{ flex: 1 }} />
            <Button title={options.submitLabel ?? 'Save'} testID="dialog-default" onPress={submit} style={{ flex: 1 }} />
          </View>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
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
