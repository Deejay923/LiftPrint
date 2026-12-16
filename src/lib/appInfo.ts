import Constants from 'expo-constants';
import { Linking, Platform, Share } from 'react-native';

import { formatErrors } from '@/lib/errorLog';

/** Where "Send feedback" goes. The one place to change it. */
export const FEEDBACK_EMAIL = 'david.morrison923@gmail.com';

/** "1.0.0 (77bac08 2026-12-16)": the version plus the build id app.config.js adds at build time. */
export function appVersionLabel(config = Constants.expoConfig): string {
  const version = config?.version ?? '?';
  const buildId = typeof config?.extra?.buildId === 'string' ? config.extra.buildId : 'dev';
  return `${version} (${buildId})`;
}

interface AndroidConstants {
  Manufacturer?: string;
  Model?: string;
  Release?: string;
}

/** "Google Pixel 8, Android 16". Read from React Native, so no extra native module. */
export function deviceLabel(os = Platform.OS, constants: unknown = Platform.constants, version: string | number = Platform.Version): string {
  if (os === 'android') {
    const { Manufacturer = '', Model = '', Release = '' } = constants as AndroidConstants;
    const maker = Manufacturer ? Manufacturer[0].toUpperCase() + Manufacturer.slice(1) : '';
    // Some makers already put their name in the model ("Pixel 8" vs "Samsung SM-S928B").
    const phone = maker && !Model.toLowerCase().startsWith(maker.toLowerCase()) ? `${maker} ${Model}` : Model;
    return `${phone || 'Unknown phone'}, Android ${Release || version}`;
  }
  return `${os} ${version}`;
}

export function feedbackSubject(version = appVersionLabel()): string {
  return `LiftPrint feedback (${version})`;
}

/** The pre-filled message: room to type first, then what's needed to reproduce a bug. */
export function feedbackBody(version = appVersionLabel(), device = deviceLabel(), errors = formatErrors()): string {
  return [
    'What happened, or what would you change? Screenshots help: attach them here.',
    '',
    '',
    '',
    '---',
    `LiftPrint ${version}`,
    device,
    ...(errors ? ['', "Recent errors (delete anything you'd rather not send):", errors] : []),
  ].join('\n');
}

export function feedbackMailto(version = appVersionLabel(), device = deviceLabel()): string {
  const q = (s: string) => encodeURIComponent(s);
  return `mailto:${FEEDBACK_EMAIL}?subject=${q(feedbackSubject(version))}&body=${q(feedbackBody(version, device))}`;
}

/** Share sheet with the same text, for people who'd rather text it or have no email app. */
export async function shareFeedback(): Promise<void> {
  await Share.share({ title: feedbackSubject(), message: feedbackBody() });
}

/** Opens the email app; falls back to the share sheet when nothing can handle mailto. */
export async function sendFeedback(): Promise<void> {
  try {
    await Linking.openURL(feedbackMailto());
  } catch {
    await shareFeedback();
  }
}
