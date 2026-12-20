/** Moves a routine pack as a file when it's too big for a link, and reads one back. */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes the message to a text file and opens the share sheet for it. */
export async function shareAsFile(text: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const file = new File(Paths.cache, 'liftprint-routines.txt');
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', dialogTitle: 'Share routines' });
}

/** The text of a file the user picks, or null if they back out. */
export async function pickTextFile(): Promise<string | null> {
  try {
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return null;
    return await new File(result.assets[0].uri).text();
  } catch (e) {
    const err = e as { code?: unknown; message?: unknown } | null;
    if (err?.code === 'ERR_PICKER_CANCELLED' || (typeof err?.message === 'string' && /cancel/i.test(err.message))) return null;
    throw e;
  }
}
