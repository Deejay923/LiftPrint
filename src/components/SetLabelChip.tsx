import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, touch, useTheme } from '@/theme';

/**
 * A set's label ("1", "W", "D", "RP", "M") drawn as a dropdown chip the height of the fields
 * beside it, so it reads as tappable: the menu behind it changes the set type or deletes the set.
 */
export function SetLabelChip({
  label,
  working,
  onPress,
  width,
  failed = false,
}: {
  label: string;
  /** Working sets in the normal text colour; warm-up, drop and rest-pause sets stand out. */
  working: boolean;
  onPress: () => void;
  width: number;
  /** Went to failure: a small F on the chip's corner. */
  failed?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Set ${label} options`}
      accessibilityHint={`${failed ? 'Went to failure. ' : ''}Change the set type or delete the set`}
      hitSlop={4}
      style={[styles.touch, { width }]}
    >
      {({ pressed }) => (
        <View style={[styles.chip, { backgroundColor: pressed ? c.border : c.surfaceAlt, borderColor: c.border }]}>
          <Text style={[styles.label, { color: working ? c.text : c.highlightInk }]}>{label}</Text>
          <Text style={[styles.caret, { color: c.textMuted }]}>▾</Text>
          {failed ? (
            <View style={[styles.mark, { backgroundColor: c.accent }]} testID="failure-mark">
              <Text style={[styles.markText, { color: c.accentText }]}>F</Text>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { alignItems: 'center', justifyContent: 'center', minHeight: touch.min },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    width: '100%',
    height: touch.min,
    paddingHorizontal: 2,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth * 2,
    justifyContent: 'center',
  },
  /** Same size and weight as the numbers in the fields next to it. */
  label: { fontSize: 17, fontWeight: '700' },
  caret: { fontSize: 12, marginTop: 2 },
  mark: { position: 'absolute', top: -5, right: -5, minWidth: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  markText: { fontSize: 11, lineHeight: 14, fontWeight: '800' },
});
