/**
 * The last few errors on this phone, so "Send feedback" can say what went wrong, including failures
 * the app otherwise swallows. Error messages only: no readings, food or weights are logged on
 * purpose. Stays on the phone until the user sends it, in a message they can read and edit first.
 */
import { File, Paths } from 'expo-file-system';

export interface LoggedError {
  /** ISO time of the latest occurrence. */
  at: string;
  where: string;
  message: string;
  count: number;
}

const FILE_NAME = 'error-log.json';
export const MAX_ERRORS = 50;
const MAX_MESSAGE = 200;
/** Keeps the mailto link a size email apps accept. */
const MAX_REPORT = 2500;

let entries: LoggedError[] | null = null;

function load(): LoggedError[] {
  if (entries) return entries;
  try {
    const file = new File(Paths.document, FILE_NAME);
    const stored: unknown = file.exists ? JSON.parse(file.textSync()) : [];
    entries = Array.isArray(stored) ? (stored as LoggedError[]) : [];
  } catch {
    entries = [];
  }
  return entries;
}

/** One line, without URL query strings (a search's text travels there). */
export function cleanMessage(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  return raw
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MESSAGE);
}

/** Never throws: logging a failure must not cause another. */
export function logError(where: string, error: unknown, now = new Date()): void {
  try {
    const list = load();
    const message = cleanMessage(error);
    const last = list[list.length - 1];
    if (last && last.where === where && last.message === message) {
      last.at = now.toISOString();
      last.count++;
    } else {
      list.push({ at: now.toISOString(), where, message, count: 1 });
      list.splice(0, list.length - MAX_ERRORS);
    }
    new File(Paths.document, FILE_NAME).writeSync(JSON.stringify(list));
  } catch {
    // Still in memory for this run.
  }
}

export function recentErrors(): readonly LoggedError[] {
  return load();
}

/** Newest first, as many as fit. Empty string when there's nothing to report. */
export function formatErrors(list: readonly LoggedError[] = recentErrors()): string {
  let out = '';
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    const line = `${e.at.slice(0, 16).replace('T', ' ')}Z ${e.where}: ${e.message}${e.count > 1 ? ` (×${e.count})` : ''}\n`;
    if (out.length + line.length > MAX_REPORT) break;
    out += line;
  }
  return out.trimEnd();
}

/** For tests. */
export function resetErrorLog(): void {
  entries = null;
}

/** Records errors nothing else catches, then lets React Native handle them as before. */
export function installErrorHandlers(): void {
  const g = globalThis as {
    ErrorUtils?: {
      getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
      setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
    };
    HermesInternal?: {
      enablePromiseRejectionTracker?: (options: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void }) => void;
    };
  };
  const previous = g.ErrorUtils?.getGlobalHandler();
  g.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    logError(isFatal ? 'crash' : 'uncaught', error);
    previous?.(error, isFatal);
  });
  // In development React Native tracks rejections itself, for the on-screen warning.
  if (!__DEV__) {
    g.HermesInternal?.enablePromiseRejectionTracker?.({ allRejections: true, onUnhandled: (_id, error) => logError('unhandled', error) });
  }
}
