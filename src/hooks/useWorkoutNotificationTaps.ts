import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useActiveWorkout } from '@/state/ActiveWorkoutContext';

/**
 * Tapping the "workout in progress" or "rest is over" notification opens the workout,
 * including when the tap launched the app from scratch.
 */
export function useWorkoutNotificationTaps(): void {
  const response = Notifications.useLastNotificationResponse();
  const { full, loading } = useActiveWorkout();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android' || loading || !response) return;
    const n = response.notification;
    const key = `${n.request.identifier}@${n.date}`;
    if (handled.current === key) return;
    handled.current = key;
    if (n.request.content.data?.kind === 'workout' && full) router.push('/workout/active');
  }, [response, loading, full]);
}
