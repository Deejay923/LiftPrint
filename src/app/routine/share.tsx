/**
 * Share routines: tick one or more, optionally add your name, and send them as a link and code
 * (or a file when they're too big for a link). The receiver opens the link or pastes the code.
 */
import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Button, Card, EmptyState, Field, Row, T } from '@/components/ui';
import { listRoutines, type RoutineSummary } from '@/db/routines';
import { packCode } from '@/db/routineShare';
import { MAX_LINK_CHARS, shareMessage } from '@/lib/routineShare';
import { shareAsFile } from '@/lib/routineShareFile';
import { space, touch, useTheme } from '@/theme';

export default function ShareRoutines() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const [routines, setRoutines] = useState<RoutineSummary[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void listRoutines(db).then(setRoutines);
  }, [db]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const send = async () => {
    setBusy(true);
    try {
      const { pack, code } = await packCode(db, picked, from);
      const message = shareMessage(pack, code);
      if (code.length > MAX_LINK_CHARS) await shareAsFile(message);
      else await Share.share({ message });
    } catch (e) {
      Dialog.alert("Couldn't share", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={[styles.header, { borderBottomColor: c.border }]}>
          <Button title="Back" variant="ghost" onPress={() => router.back()} />
          <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
            Share routines
          </T>
          <Button title="Share" onPress={send} loading={busy} disabled={picked.length === 0} testID="share-send" />
        </Row>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <T variant="small" muted>
            Sends the exercises, sets, rep ranges, rest and notes. Never your weights or history. Whoever gets it adds a copy and
            your routine stays yours.
          </T>
          <Field label="Your name (optional)" value={from} onChangeText={setFrom} placeholder="So they know who it's from" testID="share-from" />
          {routines && routines.length === 0 ? <EmptyState title="No routines to share" message="Build a routine first." /> : null}
          <Card style={{ gap: 0 }}>
            {(routines ?? []).map((r) => {
              const on = picked.includes(r.routine.id);
              return (
                <Pressable
                  key={r.routine.id}
                  onPress={() => toggle(r.routine.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={r.routine.name}
                  style={[styles.item, { borderBottomColor: c.border }]}
                >
                  <T style={{ flex: 1 }} weight="500">
                    {r.routine.name}
                  </T>
                  <T variant="small" muted>
                    {r.exerciseNames.length} exercises
                  </T>
                  <T weight="700" color={on ? c.accentInk : c.textMuted}>
                    {on ? '☑' : '☐'}
                  </T>
                </Pressable>
              );
            })}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'space-between' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 3 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.large, paddingHorizontal: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
});
