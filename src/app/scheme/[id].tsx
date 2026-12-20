/**
 * Scheme editor (`id` = 'new', a custom scheme id or a built-in's). A built-in keeps its name and
 * guide; its sets can be changed and reset to default. Saving never changes workouts or routines already planned from it.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { PlanEditor } from '@/components/PlanEditor';
import { Button, Card, Field, Row, T } from '@/components/ui';
import { getScheme, resetBuiltinScheme, saveScheme, validateScheme } from '@/db/schemes';
import { BUILTIN_SCHEMES, describeSets, timeCostMinutes, type SchemeSet } from '@/lib/schemes';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

export default function SchemeEditor() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sets, setSets] = useState<SchemeSet[]>(() =>
    Array.from({ length: 3 }, () => ({ type: 'working', rep_min: 8, rep_max: 12, to_failure: false, rir: null, rest_after_s: settings.defaultRestSeconds })),
  );
  const [saving, setSaving] = useState(false);
  const builtin = BUILTIN_SCHEMES.find((b) => b.id === id);
  const [edited, setEdited] = useState(false);

  useEffect(() => {
    if (isNew) return;
    void getScheme(db, id).then((s) => {
      if (!s) return;
      setName(s.name);
      setNote(s.note ?? '');
      setSets(s.sets);
      setEdited(Boolean(s.edited));
    });
  }, [db, id, isNew]);

  const save = async () => {
    const draft = { id: isNew ? null : id, name, note: note || null, sets };
    const problem = validateScheme(draft);
    if (problem) return Dialog.alert("Can't save yet", problem);
    setSaving(true);
    try {
      await saveScheme(db, draft);
      router.back();
    } catch (e) {
      setSaving(false);
      Dialog.alert("Couldn't save the scheme", e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={[styles.header, { borderBottomColor: c.border }]}>
          <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
          <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
            {isNew ? 'New scheme' : 'Edit scheme'}
          </T>
          <Button title="Save" onPress={save} loading={saving} testID="scheme-save" />
        </Row>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. 5 × 5" testID="scheme-name" editable={!builtin} />
          {builtin ? null : <Field
            label="Your note (optional)"
            value={note}
            onChangeText={setNote}
            placeholder="When you use it, how it should feel"
            multiline
          />}
          <Card style={{ gap: space.xs }}>
            <T variant="small" muted testID="scheme-time">
              {describeSets(sets)} · about {timeCostMinutes(sets)} min per exercise
            </T>
            <PlanEditor sets={sets} onChange={setSets} />
          </Card>
          <T variant="caption" muted>
            Changing a scheme only affects exercises you add or switch to it from now on.
          </T>
          {builtin && edited ? (
            <Button
              title="Reset to default"
              variant="secondary"
              testID="scheme-reset"
              onPress={async () => {
                await resetBuiltinScheme(db, id);
                router.back();
              }}
            />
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
