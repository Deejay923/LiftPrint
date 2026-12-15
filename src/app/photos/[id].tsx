/** One progress photo: full view, change its date, pose or note, delete (with undo). */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateSwitcher } from '@/components/DateSwitcher';
import { Dialog } from '@/components/Dialog';
import { PhotoImage } from '@/components/PhotoImage';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Field, Segmented, T } from '@/components/ui';
import { deletePhotoRow, getPhoto, restorePhotoRows, updatePhoto, type ProgressPhoto } from '@/db/progressPhotos';
import { toLocalDate } from '@/lib/dates';
import { POSES } from '@/lib/progressPhotos';
import { photoEvents } from '@/state/photoEvents';
import { useUndo } from '@/state/UndoContext';
import { space, useTheme } from '@/theme';

const NO_POSE = 'none';
const POSE_OPTIONS = [...POSES, { label: 'None', value: NO_POSE as string }];

export default function PhotoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { showUndo } = useUndo();
  const { width, height } = useWindowDimensions();
  const [photo, setPhoto] = useState<ProgressPhoto | null | undefined>(undefined);
  const [date, setDate] = useState(toLocalDate());
  const [pose, setPose] = useState<string>(NO_POSE);
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    void getPhoto(db, id).then((p) => {
      if (!alive) return;
      setPhoto(p);
      if (p) {
        setDate(p.date);
        setPose(p.pose ?? NO_POSE);
        setNote(p.note ?? '');
      }
    });
    return () => {
      alive = false;
    };
  }, [db, id]);

  const fail = (what: string) => (e: unknown) => Dialog.alert(`Couldn't ${what}`, e instanceof Error ? e.message : String(e));

  const dirty = !!photo && (date !== photo.date || (pose === NO_POSE ? null : pose) !== photo.pose || (note.trim() || null) !== photo.note);

  const save = async () => {
    if (!photo) return;
    try {
      const patch = { date, pose: pose === NO_POSE ? null : pose, note: note.trim() || null };
      await updatePhoto(db, photo.id, patch);
      setPhoto({ ...photo, ...patch });
      photoEvents.emit();
    } catch (e) {
      fail('save the photo')(e);
    }
  };

  const remove = () => {
    if (!photo) return;
    Dialog.alert('Delete this photo?', 'You can undo for a few seconds.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const snapshot = await deletePhotoRow(db, photo.id);
            photoEvents.emit();
            router.back();
            // The undo may run after this screen is gone: it only touches the database.
            showUndo('Photo deleted', async () => {
              await restorePhotoRows(db, snapshot);
              photoEvents.emit();
            });
          } catch (e) {
            fail('delete the photo')(e);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Photo" />
      {photo === undefined ? null : photo === null ? (
        <T muted style={{ padding: space.lg }}>
          This photo no longer exists.
        </T>
      ) : (
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 }} keyboardShouldPersistTaps="handled">
          <PhotoImage
            file={photo.file}
            fit="contain"
            testID="photo-full"
            style={{ width: width - space.lg * 2, height: Math.min(height * 0.6, (width - space.lg * 2) * 1.4) }}
          />
          <Card>
            <T variant="small" muted weight="600">
              DATE
            </T>
            <DateSwitcher date={date} onChange={(d) => setDate(d > toLocalDate() ? toLocalDate() : d)} />
            <T variant="small" muted weight="600">
              POSE
            </T>
            <Segmented options={POSE_OPTIONS} value={pose} onChange={setPose} testIDPrefix="photo-pose" />
            <Field label="Note" value={note} onChangeText={setNote} placeholder="Optional" multiline testID="photo-note" />
            <Button title="Save" disabled={!dirty} onPress={() => void save()} testID="photo-save" />
          </Card>
          <Button title="Delete photo" variant="danger" onPress={remove} testID="photo-delete" />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
