/**
 * Import routines: opened by a fitnessapp://import?code=… link, or from Workout → Import where
 * the code (or the whole message) is pasted. Shows what's inside, then adds each routine as a new
 * copy; nothing existing is touched.
 */
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Field, Row, T } from '@/components/ui';
import { importPack } from '@/db/routineShare';
import { decodePack, extractCode, packSummary, type Pack } from '@/lib/routineShare';
import { pickTextFile } from '@/lib/routineShareFile';
import { exerciseEvents } from '@/state/events';
import { space, useTheme } from '@/theme';

export default function ImportRoutines() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [text, setText] = useState(code ?? '');
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // What the text decodes to; nothing while it's empty.
  const { pack, error } = useMemo((): { pack: Pack | null; error: string | null } => {
    if (!text.trim()) return { pack: null, error: null };
    try {
      return { pack: decodePack(text), error: null };
    } catch (e) {
      return { pack: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [text]);

  const read = (input: string) => {
    setText(input);
    setDone(null);
    setFailure(null);
  };

  const add = async () => {
    if (!pack) return;
    setBusy(true);
    try {
      const out = await importPack(db, pack);
      // Its custom exercises may have joined movements.
      exerciseEvents.emit();
      setDone(
        `Added ${out.routines} ${out.routines === 1 ? 'routine' : 'routines'}.` +
          (out.skippedExercises ? ` ${out.skippedExercises} ${out.skippedExercises === 1 ? 'exercise was' : 'exercises were'} left out because this version of the app doesn't have them.` : ''),
      );
      setText('');
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={[styles.header, { borderBottomColor: c.border }]}>
          <Button title="Back" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/workout'))} />
          <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
            Import routines
          </T>
          <Button title="Add" onPress={add} loading={busy} disabled={!pack} testID="import-add" />
        </Row>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <T variant="small" muted>
            Paste the link or code you were sent (the whole message is fine). Each routine is added as a new copy; your own routines are never changed.
          </T>
          <Field label="Link or code" value={text} onChangeText={read} placeholder="fitnessapp://import?code=…" autoCorrect={false} autoCapitalize="none" multiline testID="import-code" />
          <Row>
            <Button
              title="Paste"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => void Clipboard.getStringAsync().then((t) => read(extractCode(t) ? t : text))}
            />
            <Button
              title="Choose file"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => void pickTextFile().then((t) => t && read(t)).catch((e: unknown) => setFailure(e instanceof Error ? e.message : String(e)))}
            />
          </Row>
          {error ?? failure ? (
            <T color={c.danger} testID="import-error">
              {error ?? failure}
            </T>
          ) : null}
          {pack ? (
            <Card style={{ gap: space.xs }} testID="import-preview">
              <T weight="600">{pack.from ? `From ${pack.from}` : 'Shared routines'}</T>
              <T muted>{packSummary(pack)}</T>
              {pack.exercises.length || pack.schemes.length ? (
                <T variant="caption" muted>
                  Includes {pack.exercises.length ? `${pack.exercises.length} custom ${pack.exercises.length === 1 ? 'exercise' : 'exercises'}` : ''}
                  {pack.exercises.length && pack.schemes.length ? ' and ' : ''}
                  {pack.schemes.length ? `${pack.schemes.length} custom ${pack.schemes.length === 1 ? 'scheme' : 'schemes'}` : ''}, added too unless you already have one with the same name.
                </T>
              ) : null}
            </Card>
          ) : null}
          {done ? (
            <Card>
              <T testID="import-done">{done}</T>
              <Button title="See my routines" variant="secondary" onPress={() => router.replace('/workout')} />
            </Card>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'space-between' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 3 },
});
