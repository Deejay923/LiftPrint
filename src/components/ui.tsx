import { useState, type ReactElement, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
  type RefreshControlProps,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { cardSurface, font, fontFamily, radius, space, touch, useTheme } from '@/theme';

/* ───────── Layout ───────── */

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  refreshControl,
  scrollRef,
}: {
  children: ReactNode;
  /** To scroll a scrolling screen from code. */
  scrollRef?: Ref<ScrollViewInstance>;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  /** Pull-to-refresh, for scrolling screens. */
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const { c } = useTheme();
  const inner = [styles.screenContent, contentStyle];
  // Padding from the insets hook, not <SafeAreaView>: that one draws its first frame unpadded and
  // then jumps, so every tab flickered under the status bar the first time it opened.
  const insets = useSafeAreaInsets();
  const pad = {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
    paddingLeft: edges.includes('left') ? insets.left : 0,
    paddingRight: edges.includes('right') ? insets.right : 0,
  };
  return (
    <View style={[{ flex: 1, backgroundColor: c.bg }, pad]}>
      {scroll ? (
        // Shrinks the scroll area above the keyboard, so the focused field can scroll into view;
        // the offset leaves a small gap between the field and the keyboard.
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={space.xl} style={{ flex: 1 }}>
          <ScrollView ref={scrollRef} contentContainerStyle={inner} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </View>
  );
}

export function Card({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View testID={testID} style={[styles.card, cardSurface(theme), style]}>
      {children}
    </View>
  );
}

export function Row({
  children,
  style,
  gap = space.sm,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

/* ───────── Text ───────── */

type TextVariant = 'number' | 'display' | 'heading' | 'title' | 'body' | 'small' | 'caption';

export function T({
  children,
  variant = 'body',
  muted,
  color,
  weight,
  style,
  numberOfLines,
  center,
  num,
  fit,
  testID,
}: {
  children: ReactNode;
  variant?: TextVariant;
  muted?: boolean;
  color?: string;
  weight?: TextStyle['fontWeight'];
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  center?: boolean;
  /** Tabular digits, so numbers line up and don't jiggle as they change. */
  num?: boolean;
  /** One line that shrinks to fit (big numbers at large system font sizes). */
  fit?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const defaultWeight: TextStyle['fontWeight'] =
    variant === 'number' || variant === 'display' || variant === 'heading' ? '700' : variant === 'title' ? '600' : '400';
  return (
    <Text
      testID={testID}
      numberOfLines={fit ? 1 : numberOfLines}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? 0.6 : undefined}
      style={[
        {
          fontFamily,
          fontSize: font[variant],
          // Always an array: switching from an array to undefined makes React Native diff it to null and crash.
          fontVariant: num || variant === 'number' ? ['tabular-nums'] : [],
          color: color ?? (muted ? c.textMuted : c.text),
          fontWeight: weight ?? defaultWeight,
          textAlign: center ? 'center' : undefined,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
      <T variant="small" muted weight="600" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {children}
      </T>
      {right}
    </Row>
  );
}

/* ───────── Buttons ───────── */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  large,
  disabled,
  loading,
  icon,
  style,
  accessibilityLabel,
  selected,
  testID,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  large?: boolean;
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** Set for toggle-style buttons so screen readers (and tests) know the state. */
  selected?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const bg =
    variant === 'primary'
      ? c.accent
      : variant === 'secondary'
        ? c.surfaceAlt
        : variant === 'danger'
          ? c.danger
          : 'transparent';
  const fg =
    variant === 'primary' ? c.accentText : variant === 'danger' ? '#FFFFFF' : variant === 'ghost' ? c.accentInk : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={selected === undefined ? undefined : { selected }}
      testID={testID}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          minHeight: large ? touch.large : touch.min,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Row gap={space.sm}>
          {icon}
          <T weight="600" color={fg} variant={large ? 'body' : 'small'}>
            {title}
          </T>
        </Row>
      )}
    </Pressable>
  );
}

/* ───────── Inputs ───────── */

export function Field({
  label,
  hint,
  error,
  style,
  ...input
}: TextInputProps & { label?: string; hint?: string; error?: string | null; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: space.xs }, style]}>
      {label ? (
        <T variant="small" muted weight="600">
          {label}
        </T>
      ) : null}
      <TextInput
        placeholderTextColor={c.textMuted}
        accessibilityLabel={input.accessibilityLabel ?? label}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[
          styles.input,
          { backgroundColor: c.surface, borderColor: error ? c.danger : focused ? c.highlight : c.borderStrong, color: c.text },
        ]}
      />
      {error ? (
        <T variant="caption" color={c.danger}>
          {error}
        </T>
      ) : hint ? (
        <T variant="caption" muted>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
  style,
  testIDPrefix,
}: {
  options: { label: string; value: V }[];
  value: V;
  onChange: (v: V) => void;
  style?: StyleProp<ViewStyle>;
  /** Gives each option the testID `<prefix>-<value>`. */
  testIDPrefix?: string;
}) {
  const { c } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: c.surfaceAlt }, style]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, active && { backgroundColor: c.surfaceRaised, borderColor: c.border }]}
          >
            <T variant="small" weight={active ? '700' : '500'} muted={!active}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ───────── Lists & states ───────── */

export function ListItem({
  title,
  subtitle,
  right,
  onPress,
  left,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  left?: ReactNode;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.listItem,
        { borderBottomColor: c.border, backgroundColor: pressed ? c.surfaceAlt : 'transparent' },
      ]}
    >
      {left}
      <View style={{ flex: 1 }}>
        <T weight="500" numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T variant="small" muted numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <T variant="title" center>
        {title}
      </T>
      {message ? (
        <T muted center>
          {message}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: space.md }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screenContent: { padding: space.lg, paddingBottom: space.xxl * 2, gap: space.md },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  button: {
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: touch.min,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontFamily,
    fontSize: font.body,
  },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3, gap: 3 },
  segment: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.large,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
