import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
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
  const pathname = usePathname();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android' || loading || !response) return;
    const n = response.notification;
    const key = `${n.request.identifier}@${n.date}`;
    if (handled.current === key) return;
    handled.current = key;
    if (n.request.content.data?.kind !== 'workout' || !full) return;
    // Already on the workout: pushing again would stack a second copy of it.
    if (pathname === '/workout/active') return;
    router.push('/workout/active');
    // pathname is read, not watched: a route change must not replay an old tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response, loading, full]);
}
