/**
 * Workout notifications, Android only. Each can be turned off in Profile.
 * - **Ongoing**: a silent, persistent "workout in progress" notification while a workout is
 *   active (industry standard for loggers), posted by the local native module
 *   `modules/workout-notification` because expo-notifications can't show a chronometer.
 *   Android animates the timer itself: elapsed workout time, or the rest counting down.
 *   Tapping it reopens the workout.
 * - **Rest over**: an alert when the rest timer ends while the app is in the background. The
 *   in-app countdown (workouts.rest_until) is the source of truth; in the foreground the app
 *   vibrates instead.
 *
 * Exact timing needs USE_EXACT_ALARM (declared in app.json, auto-granted on Android 13+).
 * Without it, Android 14+ schedules the alarm inexactly and a 90 s rest can arrive minutes late.
 */
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { formatClockTime } from '@/lib/dates';

const REST_CHANNEL = 'rest-timer';
const WORKOUT_CHANNEL = 'workout';
export const REST_ID = 'rest-timer';
const WORKOUT_URL = 'fitnessapp://workout/active';

interface NativeShowOptions {
  channelId: string;
  title: string;
  text: string;
  whenMs: number;
  countDown: boolean;
  url: string;
}
/** Null in Jest, on web, and in builds made before the module existed. */
const Native = requireOptionalNativeModule<{ show(o: NativeShowOptions): void; hide(): void }>('WorkoutNotification');

let setUp = false;

/** Call once at startup. Android 13+ only shows the permission prompt once a channel exists. */
export async function setUpWorkoutNotifications(): Promise<void> {
  if (setUp || Platform.OS !== 'android') return;
  setUp = true;
  Notifications.setNotificationHandler({
    // App open: don't pop a rest banner over the screen (the rest bar and vibration cover it).
    // The ongoing notification is posted natively, so this handler never sees it.
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  /* eslint-disable import/namespace -- AndroidImportance is a declared enum behind `export *`, which the import plugin can't follow. */
  await Notifications.setNotificationChannelAsync(REST_CHANNEL, {
    name: 'Rest timer',
    description: 'Tells you when your rest between sets is over.',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 300, 150, 300],
  });
  await Notifications.setNotificationChannelAsync(WORKOUT_CHANNEL, {
    name: 'Workout in progress',
    description: 'Stays in the notification shade while a workout is running.',
    importance: Notifications.AndroidImportance.LOW,
    showBadge: false,
  });
  /* eslint-enable import/namespace */
}

/** Asks for permission the first time; returns whether notifications can be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export interface OngoingState {
  name: string;
  startedAt: string;
  setsDone: number;
  restUntil: string | null;
}

export interface OngoingContent {
  title: string;
  text: string;
  /** Epoch ms the chronometer counts from (workout start) or down to (rest end). */
  whenMs: number;
  countDown: boolean;
}

/** What the ongoing notification shows. Pure, for tests. */
export function ongoingContent({ name, startedAt, setsDone, restUntil }: OngoingState, now: Date = new Date()): OngoingContent {
  const sets = `${setsDone} ${setsDone === 1 ? 'set' : 'sets'} done`;
  const restEnd = restUntil ? new Date(restUntil).getTime() : 0;
  if (restEnd > now.getTime()) {
    return {
      title: `Resting · ${name}`,
      text: `Next set at ${formatClockTime(new Date(restEnd))} · ${sets}`,
      whenMs: restEnd,
      countDown: true,
    };
  }
  return { title: name, text: sets, whenMs: new Date(startedAt).getTime(), countDown: false };
}

/** Shows or updates the ongoing notification in place. No-op without the native module or permission. */
export function showOngoing(state: OngoingState): void {
  if (Platform.OS !== 'android' || !Native) return;
  Native.show({ ...ongoingContent(state), channelId: WORKOUT_CHANNEL, url: WORKOUT_URL });
}

export function hideOngoing(): void {
  if (Platform.OS !== 'android' || !Native) return;
  Native.hide();
}

/** Replaces any pending rest notification. */
export async function scheduleRestEnd(restUntil: string, exerciseName?: string): Promise<void> {
  await cancelRestEnd();
  const seconds = Math.round((new Date(restUntil).getTime() - Date.now()) / 1000);
  if (seconds < 1) return;
  await Notifications.scheduleNotificationAsync({
    identifier: REST_ID,
    content: {
      title: 'Rest is over',
      body: exerciseName ? `Time for your next set of ${exerciseName}.` : 'Time for your next set.',
      data: { kind: 'workout' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      channelId: REST_CHANNEL,
    },
  });
}

export async function cancelRestEnd(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REST_ID);
  await Notifications.dismissNotificationAsync(REST_ID).catch(() => {});
}
