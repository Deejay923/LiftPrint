import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Button, Card, Row, T } from '@/components/ui';
import { SEED_EXERCISES } from '@/data/exercises';
import { entrySlug, plannedSetsFor, PROGRAMS, programDrafts, suggestedProgram, type Program } from '@/data/programs';
import { addRoutinesToFolder } from '@/db/routines';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, useTheme } from '@/theme';

const NAME = new Map(SEED_EXERCISES.map((e) => [e.slug, e.name]));

export default function Programs() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const suggested = suggestedProgram(settings.experience);
  const [adding, setAdding] = useState<string | null>(null);

  // The suggested program first; the rest in their usual order.
  const ordered = [...PROGRAMS].sort((a, b) => Number(b.id === suggested) - Number(a.id === suggested));

  const add = async (p: Program) => {
    setAdding(p.id);
    try {
      const folder = await addRoutinesToFolder(db, p.name, programDrafts(p));
      router.back();
      Dialog.alert('Program added', `${p.routines.length} routines are in the “${folder}” folder. Edit any of them to fit your gym.`);
    } catch (e) {
      Dialog.alert("Couldn't add the program", e instanceof Error ? e.message : String(e));
    } finally {
      setAdding(null);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <Row style={[styles.header, { borderBottomColor: c.border }]}>
        <Button title="Close" variant="ghost" onPress={() => router.back()} />
        <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
          Starter programs
        </T>
        <View style={{ width: 72 }} />
      </Row>
      <ScrollView contentContainerStyle={styles.content}>
        <T muted>
          Each program is copied in as normal routines you can edit. Compound lifts start at 3 × 5–8 and the rest at
          3 × 8–12; when you hit the top of the range on every set, the app adds weight for you next time.
        </T>
        {ordered.map((p) => (
          <Card key={p.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="title" style={{ flex: 1 }}>
                {p.name}
              </T>
              {p.id === suggested ? (
                <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
                  <T variant="caption" weight="700" color={c.accentInk}>
                    Suggested for you
                  </T>
                </View>
              ) : null}
            </Row>
            <T variant="small" muted weight="600">
              {p.daysPerWeek}
            </T>
            <T variant="small">{p.why}</T>
            {p.routines.map((r) => (
              <View key={r.name} style={{ gap: 2 }}>
                <T weight="600">{r.name}</T>
                <T variant="small" muted>
                  {r.exercises.map((e) => `${NAME.get(entrySlug(e)) ?? entrySlug(e)} ${plannedSetsFor(e).length}×`).join(' · ')}
                </T>
              </View>
            ))}
            <Button
              title="Add to my routines"
              onPress={() => void add(p)}
              loading={adding === p.id}
              disabled={adding != null}
              testID={`add-program-${p.id}`}
            />
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 2 },
  badge: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
});
