import { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Row, T } from '@/components/ui';
import { addDays, parseLocalDate, toLocalDate } from '@/lib/dates';
import { KCAL_TOLERANCE_PCT, PROTEIN_MIN_PCT, ROW_ID, ROW_LABEL, type RowScore, type ScoreRow } from '@/lib/weeklyScore';
import { MIN_LOGGED_SHARE } from '@/lib/progressStats';
import { radius, space, useTheme } from '@/theme';

/** "3 of 5" (the score). */
export function scoreText(hitCount: number, total: number): string {
  return `${hitCount} of ${total}`;
}

/** One dot per row that's on, filled once its target is reached (Today's card, each Progress week). */
export function ScoreDots({ rows }: { rows: readonly RowScore[] }) {
  const { c } = useTheme();
  return (
    <Row gap={4}>
      {rows.map((r) => (
        <View
          key={r.row}
          testID={`week-dot-${ROW_ID[r.row]}${r.hit ? '-hit' : ''}`}
          style={{
            width: 10,
            height: 10,
            borderRadius: radius.pill,
            backgroundColor: r.hit ? c.accent : c.surfaceAlt,
            borderWidth: 1,
            borderColor: r.hit ? c.accent : c.border,
          }}
        />
      ))}
    </Row>
  );
}

/** "Calories done, Protein 2 of 4, ..." for a screen reader, since the dots say nothing. */
export function rowsLabel(rows: readonly RowScore[]): string {
  return rows.map((r) => `${ROW_LABEL[r.row]} ${r.hit ? 'done' : `${r.count} of ${r.target}`}`).join(', ');
}

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FOOD_ROWS: readonly ScoreRow[] = ['kcal', 'protein', 'logging'];

/**
 * The weekly rows (plan H1, H8): label, count / target, a tick once the target is reached, and the
 * week's 7 days with the ones that counted filled. Days still to come (and today, for food, which
 * counts tomorrow) are faded. A row that isn't reached is plain grey, never red.
 */
export function ScoreRows({ rows, weekKey, today = toLocalDate() }: { rows: readonly RowScore[]; weekKey: string; today?: string }) {
  const { c } = useTheme();
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekKey, i));
  return (
    <View style={{ gap: space.md }}>
      {rows.map((r) => (
        <View
          key={r.row}
          style={{ gap: 4 }}
          testID={`week-row-${ROW_ID[r.row]}`}
          accessible
          accessibilityLabel={`${ROW_LABEL[r.row]}: ${r.count} of ${r.target}${r.hit ? ', done' : ''}${
            r.days.length ? `. ${r.days.map((d) => DAY_NAME[parseLocalDate(d).getDay()]).join(', ')}` : ''
          }`}
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="small" weight="600">
              {ROW_LABEL[r.row]}
            </T>
            <Row gap={space.sm}>
              <T variant="small" muted testID={`week-count-${ROW_ID[r.row]}`}>
                {r.count}/{r.target}
              </T>
              <T variant="small" weight="700" color={c.accent} style={{ width: 14, textAlign: 'center' }}>
                {r.hit ? '✓' : ''}
              </T>
            </Row>
          </Row>
          <Row gap={4}>
            {week.map((d) => {
              const on = r.days.includes(d);
              const pending = d > today || (d === today && FOOD_ROWS.includes(r.row));
              return (
                <View
                  key={d}
                  testID={`week-day-${ROW_ID[r.row]}-${d}${on ? '-hit' : ''}`}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingVertical: 2,
                    borderRadius: radius.sm,
                    backgroundColor: on ? (r.hit ? c.accent : c.textMuted) : c.surfaceAlt,
                    opacity: pending ? 0.4 : 1,
                  }}
                >
                  <T variant="caption" weight="600" color={on ? (r.hit ? c.accentText : c.surface) : c.textMuted}>
                    {DAY_LETTER[parseLocalDate(d).getDay()]}
                  </T>
                </View>
              );
            })}
          </Row>
        </View>
      ))}
    </View>
  );
}

/** A bottom sheet with a title, content and a Close button. */
export function InfoSheet({
  visible,
  title,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
        onPress={onClose}
        accessibilityLabel="Close"
      >
        <Pressable
          onPress={() => {}}
          testID={testID}
          style={{
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: 1,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            maxHeight: '80%',
            paddingBottom: insets.bottom + space.md,
          }}
        >
          <T variant="small" muted weight="600" style={{ padding: space.lg }}>
            {title}
          </T>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md }}>
            {children}
          </ScrollView>
          <Button title="Close" variant="ghost" onPress={onClose} testID="sheet-close" />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** "How it's counted" (plan H1, H3, H7). */
export function HowCountedSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const lines: [string, string][] = [
    ['Calories', `A day counts when you logged it and ate within ${KCAL_TOLERANCE_PCT}% of that day's calorie goal, over or under.`],
    ['Protein', `A day counts when you logged it and reached ${PROTEIN_MIN_PCT}% of that day's protein goal.`],
    ['Logging', `A day counts as logged when it has at least ${Math.round(MIN_LOGGED_SHARE * 100)}% of its calorie goal in the diary. Logging a day you went over still counts here. Off unless you turn it on.`],
    ['Workouts', 'A day with a finished workout that has at least one completed set. Two sessions in a day count once.'],
    ['Weigh-ins', 'A day with a weigh-in, from the app or Health Connect.'],
  ];
  return (
    <InfoSheet visible={visible} title="How the week is counted" onClose={onClose} testID="week-info-sheet">
      {lines.map(([k, v]) => (
        <View key={k} style={{ gap: 2 }}>
          <T weight="600">{k}</T>
          <T variant="small" muted>
            {v}
          </T>
        </View>
      ))}
      <T variant="small" muted>
        Today&apos;s food is counted once the day is over. Each day is judged against the goals you had on that
        day (days from before your goals were first recorded use the earliest ones on record). Weeks are scored
        with your targets as they are now, so changing a target changes past weeks too.
      </T>
      <T variant="small" muted>
        Active calories from a watch are never used. Set the targets, or turn a row off, in Profile → Goals →
        Weekly goals. Your first week only asks for the days that were left in it.
      </T>
    </InfoSheet>
  );
}
