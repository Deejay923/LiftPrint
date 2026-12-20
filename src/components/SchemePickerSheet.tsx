import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import { BottomSheet } from '@/components/Sheet';
import { Button, Row, T } from '@/components/ui';
import { listSchemes } from '@/db/schemes';
import { describeSets, SCHEME_DISCLAIMER, timeCostMinutes, type Scheme } from '@/lib/schemes';
import { radius, space, touch, useTheme } from '@/theme';

/** The full guide card for one scheme, as a dialog. */
export function showSchemeInfo(s: Scheme) {
  const time = `About ${timeCostMinutes(s.sets)} min per exercise · ${describeSets(s.sets)}`;
  if (!s.guide) {
    return Dialog.alert(s.name, [s.note || 'Your own scheme.', time].join('\n\n'));
  }
  const g = s.guide;
  Dialog.alert(
    s.name,
    [
      g.summary,
      `Best for: ${g.bestFor}`,
      `How it feels: ${g.howItFeels}`,
      time,
      `Trade-offs: ${g.tradeOffs}`,
      `Caution: ${g.caution}`,
      SCHEME_DISCLAIMER,
    ].join('\n\n'),
  );
}

/**
 * Bottom sheet listing every scheme with its summary, best-for, time and effort, a ⓘ for the
 * full card, and a link to "Which should I use?". With `alwaysLabel`, a toggle lets the choice
 * also become that exercise's default.
 */
export function SchemePickerSheet({
  visible,
  title,
  currentId,
  alwaysLabel,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  currentId?: string | null;
  alwaysLabel?: string;
  onPick: (scheme: Scheme, always: boolean) => void;
  onClose: () => void;
}) {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [always, setAlways] = useState(false);

  const [wasVisible, setWasVisible] = useState(visible);
  // Each opening starts with "always use" off (adjusting state on a prop change, React's pattern).
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setAlways(false);
  }
  useEffect(() => {
    if (visible) void listSchemes(db).then(setSchemes);
  }, [db, visible]);

  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel="Close schemes" testID="scheme-sheet" style={styles.sheet}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title" style={{ flex: 1 }} numberOfLines={1}>
          {title}
        </T>
        <Button
          title="Which should I use?"
          variant="ghost"
          testID="scheme-guide-link"
          onPress={() => {
            onClose();
            router.push('/scheme/guide');
          }}
        />
      </Row>
      {alwaysLabel ? (
        <Pressable
          onPress={() => setAlways((a) => !a)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: always }}
          testID="scheme-always"
          style={[styles.always, { backgroundColor: c.surfaceAlt }]}
        >
          <View style={[styles.box, { borderColor: c.accent, backgroundColor: always ? c.accent : 'transparent' }]}>
            {always ? (
              <T variant="caption" weight="700" color={c.accentText}>
                ✓
              </T>
            ) : null}
          </View>
          <T variant="small" style={{ flex: 1 }}>
            {alwaysLabel}
          </T>
        </Pressable>
      ) : null}
      <ScrollView style={{ maxHeight: 460 }}>
        {schemes.map((s) => {
          const selected = s.id === currentId;
          return (
            <Pressable
              key={s.id}
              onPress={() => {
                onClose();
                onPick(s, always);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={s.name}
              style={({ pressed }) => [
                styles.option,
                { borderBottomColor: c.border, backgroundColor: selected ? c.accentSoft : pressed ? c.surfaceAlt : 'transparent' },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <T weight={selected ? '700' : '600'}>
                  {s.name}
                  {s.builtin ? '' : '  · yours'}
                </T>
                <T variant="small" muted numberOfLines={2}>
                  {s.guide ? s.guide.summary : s.note || describeSets(s.sets)}
                </T>
                {s.guide ? (
                  <T variant="caption" muted numberOfLines={1}>
                    {s.guide.bestFor}
                  </T>
                ) : null}
                <T variant="caption" color={c.accentInk}>
                  ~{timeCostMinutes(s.sets)} min{s.guide ? ` · ${s.guide.howItFeels}` : ''}
                </T>
              </View>
              <Pressable
                onPress={() => showSchemeInfo(s)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`About ${s.name}`}
                style={styles.info}
              >
                <T variant="title" color={c.accentInk}>
                  ⓘ
                </T>
              </Pressable>
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { padding: space.lg, gap: space.sm },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.sm },
  info: { minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
  always: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.sm, minHeight: touch.min },
  box: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
