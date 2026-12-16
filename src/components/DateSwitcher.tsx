import { Pressable, StyleSheet } from 'react-native';

import { Row, T } from '@/components/ui';
import { addDays, formatDateLabel, toLocalDate } from '@/lib/dates';
import { space, touch, useTheme } from '@/theme';

/** ‹ Today ›. Tapping the label jumps back to today; future dates are allowed unless `max` is given. */
export function DateSwitcher({ date, onChange, max }: { date: string; onChange: (date: string) => void; max?: string }) {
  const { c } = useTheme();
  const today = toLocalDate();
  const atMax = max !== undefined && date >= max;
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous day"
        testID="date-prev"
        style={styles.arrow}
        onPress={() => onChange(addDays(date, -1))}
      >
        <T variant="heading">‹</T>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={date === today ? 'Today' : `${formatDateLabel(date, today)}. Jump to today`}
        testID="date-label"
        style={[styles.label, date !== today && { backgroundColor: c.surfaceAlt }]}
        onPress={() => onChange(today)}
      >
        <T variant="title">{formatDateLabel(date, today)}</T>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next day"
        testID="date-next"
        style={[styles.arrow, atMax && { opacity: 0.3 }]}
        disabled={atMax}
        accessibilityState={{ disabled: atMax }}
        onPress={() => onChange(addDays(date, 1))}
      >
        <T variant="heading">›</T>
      </Pressable>
    </Row>
  );
}

const styles = StyleSheet.create({
  arrow: { minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
  label: { minHeight: touch.min, paddingHorizontal: space.lg, borderRadius: 999, justifyContent: 'center' },
});
