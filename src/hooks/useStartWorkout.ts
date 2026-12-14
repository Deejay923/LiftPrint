import { router } from 'expo-router';
import { useState } from 'react';

import { Dialog } from '@/components/Dialog';
import { ActiveWorkoutExistsError } from '@/db/workouts';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';

/**
 * Starts an empty or routine workout and opens it. `starting` is the id being started ('empty' for
 * the empty one), so buttons can show a spinner and a second tap can't start two.
 */
export function useStartWorkout() {
  const aw = useActiveWorkout();
  const [starting, setStarting] = useState<string | null>(null);

  const begin = async (key: string, run: () => Promise<void>) => {
    if (starting) return;
    setStarting(key);
    try {
      await run();
      router.push('/workout/active');
    } catch (e) {
      if (e instanceof ActiveWorkoutExistsError) {
        if (key === 'empty') {
          // Started already (another tap or screen got there first): just open it.
          await aw.reload();
          router.push('/workout/active');
        } else {
          Dialog.alert('Workout in progress', 'Finish or discard the workout in progress before starting another.', [
            { text: 'OK', style: 'cancel' },
            { text: 'Resume', onPress: () => router.push('/workout/active') },
          ]);
        }
      } else {
        Dialog.alert("Couldn't start a workout", e instanceof Error ? e.message : String(e));
      }
    } finally {
      setStarting(null);
    }
  };

  return {
    starting,
    startEmpty: () => begin('empty', aw.start),
    startRoutine: (id: string) => begin(id, () => aw.startRoutine(id)),
  };
}
