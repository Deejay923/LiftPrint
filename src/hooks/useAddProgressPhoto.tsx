import { File } from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Dialog } from '@/components/Dialog';
import { ActionSheet } from '@/components/Sheet';
import { addPhoto } from '@/db/progressPhotos';
import { toLocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';
import { PhotoPermissionError } from '@/lib/photos';
import {
  deleteProgressPhotoFile,
  pickProgressImage,
  POSES,
  saveProgressImage,
  type Pose,
} from '@/lib/progressPhotos';
import { photoEvents } from '@/state/photoEvents';

/**
 * "Add photo": camera or gallery, then an optional pose, then the shrink-and-save (plan G7).
 * `add()` opens the first menu; render `sheets` once on the screen. The photo is dated today and
 * can be changed on the photo's own screen.
 */
export function useAddProgressPhoto(onAdded?: (id: string) => void): { add: () => void; sheets: ReactNode; busy: boolean } {
  const db = useSQLiteContext();
  const [sourceMenu, setSourceMenu] = useState(false);
  const [poseMenu, setPoseMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The picked image waiting for a pose. */
  const picked = useRef<string | null>(null);
  /** Set when a pose (or "No pose") was chosen, so closing the menu isn't read as cancelling. */
  const chose = useRef(false);

  const fail = (e: unknown) =>
    Dialog.alert(e instanceof PhotoPermissionError ? 'Permission needed' : "Couldn't add the photo", e instanceof Error ? e.message : String(e));

  const pick = async (source: 'camera' | 'library') => {
    try {
      const uri = await pickProgressImage(source);
      if (!uri) return;
      picked.current = uri;
      chose.current = false;
      setPoseMenu(true);
    } catch (e) {
      fail(e);
    }
  };

  const save = async (pose: Pose | null) => {
    const uri = picked.current;
    picked.current = null;
    if (!uri) return;
    setBusy(true);
    const id = newId();
    let file: string | null = null;
    try {
      file = await saveProgressImage(uri, id);
      await addPhoto(db, { id, date: toLocalDate(), file, pose });
      photoEvents.emit();
      onAdded?.(id);
    } catch (e) {
      // No row, so no orphan file either.
      deleteProgressPhotoFile(file);
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  // Backing out of the pose menu drops the picked image (and its cache file with it).
  useEffect(() => {
    if (poseMenu || chose.current || !picked.current) return;
    const uri = picked.current;
    picked.current = null;
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch {
      // Cleared with the cache anyway.
    }
  }, [poseMenu]);

  const choose = (pose: Pose | null) => {
    chose.current = true;
    void save(pose);
  };

  const sheets = (
    <>
      <ActionSheet
        visible={sourceMenu}
        title="Add a progress photo"
        onClose={() => setSourceMenu(false)}
        options={[
          { label: 'Take a photo', onPress: () => void pick('camera') },
          { label: 'Choose from gallery', onPress: () => void pick('library') },
        ]}
      />
      <ActionSheet
        visible={poseMenu}
        title="Which pose is this?"
        onClose={() => setPoseMenu(false)}
        options={[...POSES.map((p) => ({ label: p.label, onPress: () => choose(p.value) })), { label: 'No pose', onPress: () => choose(null) }]}
      />
    </>
  );

  return { add: () => !busy && setSourceMenu(true), sheets, busy };
}
