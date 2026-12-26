import type { WatchSessionInput } from '@/db/watchSessions';

/**
 * HealthKit HKWorkoutActivityType names mapped to Health Connect ExerciseType numbers
 * (src/lib/watchSessions.ts TYPE_LABEL). Anything not listed maps to 0 ("Other workout").
 */
export const HK_ACTIVITY_TO_HC: Readonly<Record<string, number>> = {
  traditionalStrengthTraining: 70,
  functionalStrengthTraining: 81,
  walking: 79,
  running: 56,
  cycling: 8,
  highIntensityIntervalTraining: 36,
  yoga: 83,
  rowing: 53,
  elliptical: 25,
  stairClimbing: 68,
  stairs: 68,
  swimming: 73,
  hiking: 37,
  pilates: 48,
  jumpRope: 41,
  martialArts: 44,
  dance: 16,
};

export interface AppleWorkoutSample {
  uuid: string;
  startDate: string;
  endDate: string;
  /** CamelCase HealthKit activity-type name; adapt numeric raw values in the HealthKit adapter if the library returns numbers. */
  activityType: string;
  brandName?: string | null;
  sourceId: string | null;
}

/** Converts one HealthKit workout sample into the app's WatchSessionInput shape. */
export function appleWorkoutToSession(w: AppleWorkoutSample): WatchSessionInput {
  return {
    id: w.uuid,
    startTime: w.startDate,
    endTime: w.endDate,
    exerciseType: Object.hasOwn(HK_ACTIVITY_TO_HC, w.activityType) ? HK_ACTIVITY_TO_HC[w.activityType] : 0,
    title: w.brandName?.trim() || null,
    source: w.sourceId,
    autoRecorded: false,
  };
}
