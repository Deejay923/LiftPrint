import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Field, T } from '@/components/ui';
import { radius, space, touch, useTheme } from '@/theme';

export interface SheetOption {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** Shows a tick, for choices like the set type. */
  selected?: boolean;
  /** A short explanation under the label. */
  detail?: string;
}

/** A bottom sheet of choices (Android alerts only allow three buttons). */
export function ActionSheet({
  visible,
  title,
  options,
  onClose,
}: {
  visible: boolean;
  title?: string;
  options: SheetOption[];
  onClose: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu">
        <Pressable
          style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + space.md }]}
          onPress={() => {}}
        >
          {title ? (
            <T variant="small" muted weight="600" style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
              {title}
            </T>
          ) : null}
          {options.map((o) => (
            <Pressable
              key={o.label}
              accessibilityRole="button"
              accessibilityLabel={o.label}
              accessibilityHint={o.detail}
              accessibilityState={o.selected === undefined ? undefined : { selected: o.selected }}
              onPress={() => {
                onClose();
                o.onPress();
              }}
              style={({ pressed }) => [styles.option, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
            >
              <View style={{ flex: 1 }}>
                <T color={o.destructive ? c.danger : undefined} weight={o.selected ? '700' : '400'}>
                  {o.label}
                </T>
                {o.detail ? (
                  <T variant="caption" muted>
                    {o.detail}
                  </T>
                ) : null}
              </View>
              {o.selected ? <T color={c.accentInk}>✓</T> : null}
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface PromptProps {
  visible: boolean;
  title: string;
  message?: string;
  initial?: string;
  placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
  multiline?: boolean;
  submitLabel?: string;
  /** Returns an error message, or null when the text is acceptable. */
  validate?: (text: string) => string | null;
  /** An optional second field under the first (e.g. waist next to weight). Its text is passed as onSubmit's 2nd argument. */
  extra?: { label: string; initial?: string; placeholder?: string; keyboardType?: 'default' | 'decimal-pad' | 'number-pad'; validate?: (text: string) => string | null };
  onSubmit: (text: string, extraText: string) => void;
  onClose: () => void;
}

/** A small dialog with one text field. The field starts from `initial` each time it opens. */
export function PromptSheet(props: PromptProps) {
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {props.visible ? <PromptBody {...props} /> : null}
    </Modal>
  );
}

function PromptBody({
  title,
  message,
  initial = '',
  placeholder,
  keyboardType = 'default',
  multiline,
  submitLabel = 'Save',
  validate,
  extra,
  onSubmit,
  onClose,
}: PromptProps) {
  const { c } = useTheme();
  const [text, setText] = useState(initial);
  const [extraText, setExtraText] = useState(extra?.initial ?? '');
  const [error, setError] = useState<string | null>(null);
  const [extraError, setExtraError] = useState<string | null>(null);

  const submit = () => {
    const e = validate?.(text) ?? null;
    const x = extra?.validate?.(extraText) ?? null;
    if (e || x) {
      setError(e);
      setExtraError(x);
      return;
    }
    onClose();
    onSubmit(text, extraText);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Pressable style={[styles.backdrop, { justifyContent: 'center' }]} onPress={onClose}>
        <Pressable style={[styles.dialog, { backgroundColor: c.surface, borderColor: c.border }]} onPress={() => {}}>
          <T variant="title">{title}</T>
          {message ? <T muted>{message}</T> : null}
          <Field
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            autoFocus
            placeholder={placeholder}
            keyboardType={keyboardType}
            multiline={multiline}
            error={error}
            accessibilityLabel={title}
            onSubmitEditing={multiline || extra ? undefined : submit}
          />
          {extra ? (
            <Field
              label={extra.label}
              value={extraText}
              onChangeText={(t) => {
                setExtraText(t);
                setExtraError(null);
              }}
              placeholder={extra.placeholder}
              keyboardType={extra.keyboardType}
              error={extraError}
              accessibilityLabel={extra.label}
              onSubmitEditing={submit}
            />
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end' }}>
            <Button title="Cancel" variant="ghost" onPress={onClose} />
            <Button title={submitLabel} onPress={submit} />
          </View>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: space.sm,
  },
  option: { minHeight: touch.large, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center' },
  dialog: {
    margin: space.lg,
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
