/** "Which should I use?": a short comparison of the built-in schemes and a plain decision path. */
import { router, Stack } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { showSchemeInfo } from '@/components/SchemePickerSheet';
import { Button, Card, Row, SectionTitle, T } from '@/components/ui';
import {
  BUILTIN_SCHEMES,
  DECISION_PATH,
  describeSets,
  REST_PAUSE_VS_MYO,
  SCHEME_DISCLAIMER,
  timeCostMinutes,
} from '@/lib/schemes';
import { SORENESS_NOTE } from '@/lib/guidance';
import { space, useTheme } from '@/theme';

export default function SchemeGuide() {
  const { c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <Row style={[styles.header, { borderBottomColor: c.border }]}>
        <Button title="Close" variant="ghost" onPress={() => router.back()} />
        <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
          Which should I use?
        </T>
        <View style={{ width: 64 }} />
      </Row>
      <ScrollView contentContainerStyle={styles.content} testID="scheme-guide">
        <SectionTitle>Quick answer</SectionTitle>
        <Card style={{ gap: space.md }}>
          {DECISION_PATH.map((step) => (
            <View key={step.when} style={{ gap: 2 }}>
              <T weight="600">{step.when}</T>
              <T variant="small" muted>
                → {step.use}
              </T>
            </View>
          ))}
        </Card>

        <SectionTitle>Compare</SectionTitle>
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {BUILTIN_SCHEMES.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => showSchemeInfo(s)}
              accessibilityRole="button"
              accessibilityLabel={`About ${s.name}`}
              style={({ pressed }) => [styles.tableRow, { borderBottomColor: c.border, backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <T weight="600">{s.name}</T>
                <T variant="caption" muted>
                  {describeSets(s.sets)} · ~{timeCostMinutes(s.sets)} min · {s.guide?.howItFeels}
                </T>
                <T variant="small" muted>
                  {s.guide?.bestFor}
                </T>
              </View>
              <T color={c.accentInk}>ⓘ</T>
            </Pressable>
          ))}
        </Card>

        <SectionTitle>Rest-pause or myo-reps?</SectionTitle>
        <Card>
          <T variant="small">{REST_PAUSE_VS_MYO}</T>
        </Card>

        <T variant="caption" muted center>
          Times are per exercise, including rests. {SCHEME_DISCLAIMER}
        </T>
        <T variant="caption" muted center testID="soreness-note">
          {SORENESS_NOTE}
        </T>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 2 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
});
