import { Platform } from 'react-native';

interface AndroidConstants {
  Fingerprint?: string;
  Model?: string;
  Brand?: string;
}

/**
 * True on an Android emulator (generic/sdk_gphone fingerprint). The e2e seed link wipes the
 * database, so it must do nothing on a real phone.
 */
export function isEmulator(os: string = Platform.OS, constants: unknown = Platform.constants): boolean {
  if (os !== 'android') return false;
  const { Fingerprint = '', Model = '' } = (constants ?? {}) as AndroidConstants;
  return /generic|emulator|sdk_gphone/i.test(`${Fingerprint} ${Model}`);
}
