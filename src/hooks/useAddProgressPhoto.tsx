import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Dialog } from '@/components/Dialog';
import { ActionSheet } from '@/components/Sheet';
import { addPhoto } from '@/db/progressPhotos';
import { toLocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';
import { deleteCacheFile, PhotoPermissionError } from '@/lib/photos';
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
  /** The picked image waiting for a pose. save() takes it before the menu's close lands. */
  const picked = useRef<string | null>(null);

  const fail = (e: unknown) =>
    Dialog.alert(e instanceof PhotoPermissionError ? 'Permission needed' : "Couldn't add the photo", e instanceof Error ? e.message : String(e));

  const pick = async (source: 'camera' | 'library') => {
    try {
      const uri = await pickProgressImage(source);
      if (!uri) return;
      picked.current = uri;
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

  // Backing out of the pose menu drops the picked image (and its cache file with it). A chosen pose
  // also closes the menu, but save() has already taken the image by then.
  useEffect(() => {
    if (poseMenu || !picked.current) return;
    deleteCacheFile(picked.current);
    picked.current = null;
  }, [poseMenu]);

  const choose = (pose: Pose | null) => void save(pose);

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
