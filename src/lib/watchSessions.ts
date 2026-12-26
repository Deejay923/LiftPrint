/**
 * Rules for workouts a watch logged in Health Connect: what they're called, whether they count
 * toward the weekly score's Workouts row, and when one is really a workout done in this app.
 * Pure; src/db/watchSessions.ts stores them.
 */
import type { WatchSession } from '@/db/watchSessions';

/** A watch session must last this long to count toward the score, whatever the type (walks too). */
export const MIN_SCORE_MINUTES = 30;

/** Health Connect's exercise type numbers we name; anything else reads "Workout". */
export const TYPE_LABEL: Record<number, string> = {
  0: 'Other workout',
  8: 'Biking',
  9: 'Stationary bike',
  13: 'Calisthenics',
  16: 'Dancing',
  25: 'Elliptical',
  26: 'Exercise class',
  36: 'HIIT',
  37: 'Hiking',
  41: 'Jump rope',
  44: 'Martial arts',
  48: 'Pilates',
  53: 'Rowing',
  54: 'Rowing machine',
  56: 'Running',
  57: 'Treadmill run',
  68: 'Stair climbing',
  69: 'Stair machine',
  70: 'Strength training',
  73: 'Swimming',
  74: 'Swimming',
  79: 'Walking',
  81: 'Weightlifting',
  83: 'Yoga',
};

export const typeLabel = (n: number): string => TYPE_LABEL[n] ?? 'Workout';

/** What the Health tab calls a session: the title the watch wrote, else its type. */
export const sessionName = (s: Pick<WatchSession, 'title' | 'exercise_type'>): string => s.title?.trim() || typeLabel(s.exercise_type);

/** The key "Don't count …" stores: by title when there is one, else by type. */
export const exclusionKey = (s: Pick<WatchSession, 'title' | 'exercise_type'>): string =>
  s.title?.trim() ? `title:${s.title.trim()}` : `type:${s.exercise_type}`;

/** "Sauna sessions" / "Walking sessions", for the menu and the settings list. */
export const exclusionLabel = (key: string): string => {
  if (key.startsWith('title:')) return `${key.slice(6)} sessions`;
  const n = Number(key.slice(5));
  return `${typeLabel(Number.isFinite(n) ? n : -1)} sessions`;
};

export const minutesOf = (s: Pick<WatchSession, 'start_time' | 'end_time'>): number =>
  Math.max(0, Math.round((Date.parse(s.end_time) - Date.parse(s.start_time)) / 60_000));

export type CountVerdict = 'counts' | 'short' | 'auto' | 'excluded';

/** Whether one session counts toward the score, or why not. */
export function countVerdict(s: WatchSession, excluded: readonly string[]): CountVerdict {
  if (excluded.includes(exclusionKey(s))) return 'excluded';
  if (s.auto_recorded) return 'auto';
  return minutesOf(s) >= MIN_SCORE_MINUTES ? 'counts' : 'short';
}

/** The days the sessions count on (one day is one, however many sessions), oldest first. */
export function watchTrainingDates(sessions: readonly WatchSession[], excluded: readonly string[]): string[] {
  return [...new Set(sessions.filter((s) => countVerdict(s, excluded) === 'counts').map((s) => s.date))].sort();
}

/** Lifting days from this app plus the days a watch session counts: one day counts once. */
export function mergeTrainingDates(liftprint: readonly string[], watch: readonly string[]): string[] {
  return [...new Set([...liftprint, ...watch])].sort();
}

/**
 * True when a session is the same effort as a workout logged in this app: the overlap is over half
 * of the shorter of the two. Such a session is shown as the workout, not as a second row.
 */
export function overlapsWorkout(s: Pick<WatchSession, 'start_time' | 'end_time'>, w: { started_at: string; ended_at: string | null }): boolean {
  const a0 = Date.parse(s.start_time);
  const a1 = Date.parse(s.end_time);
  const b0 = Date.parse(w.started_at);
  const b1 = w.ended_at ? Date.parse(w.ended_at) : NaN;
  if (![a0, a1, b0, b1].every(Number.isFinite)) return false;
  const overlap = Math.min(a1, b1) - Math.max(a0, b0);
  const shorter = Math.min(a1 - a0, b1 - b0);
  return shorter > 0 && overlap > shorter / 2;
}
