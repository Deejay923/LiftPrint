import type { HealthMetric } from '@/lib/healthCards';

/**
 * User-facing explanations for health data. Active calories are shown for interest only
 * and never change the food budget; the app explains why rather than hiding the number.
 */
export const ACTIVE_KCAL_SHORT = 'An estimate. Not added to your food budget.';

export const ACTIVE_KCAL_WHY = [
  'Watches and phones guess calories burned from heart rate and movement. Independent studies have found these guesses off by 25% or more, and they usually run high.',
  'Your calorie goal already includes your training, through the activity level you picked. Adding these on top would count the same workout twice.',
  'Use them to compare one day with another, not to earn extra food.',
];

export const HEALTH_FRESHNESS =
  'Health Connect updates when your watch, scale or other apps sync to it, so numbers can lag a few minutes behind.';

export const CONNECT_TITLE = 'See your steps and weight here';
export const CONNECT_BODY =
  'Connect Health Connect to read steps, active calories, weigh-ins, sleep and more from your watch, scale or other apps. Read-only; nothing is written back.';
export const NEEDS_UPDATE = 'Health Connect needs an update from the Play Store before steps and weight can show here.';
export const PLAY_STORE_URL = 'market://details?id=com.google.android.apps.healthdata';

const READING_NOTE = 'Readings come now and then, so this shows the latest one on or before the day. With several in a day, the last one counts.';

export const SOURCE_NOTE = 'From Health Connect. Different from another app? Change the source order in Health Connect.';

/** How each number on a metric screen is worked out. */
export const METRIC_NOTES: Record<HealthMetric, readonly string[]> = {
  steps: ['The day\'s total from Health Connect, which counts a phone and a watch recording the same walk only once.', SOURCE_NOTE],
  distance_m: ['The day\'s total distance from Health Connect, which counts a phone and a watch recording the same walk only once.', SOURCE_NOTE],
  lean_mass_kg: [READING_NOTE, 'Everything that isn\'t fat: muscle, bone and water. Scales estimate it from body fat, so follow the direction over weeks.'],
  sleep_min: ['Each night counts on the day you wake up, and naps that day add to it. Time awake is left out, as your sleep app records it.'],
  resting_hr: ['The day\'s average of the resting heart rate your watch or app reports to Health Connect.'],
  weight: ['Weigh-ins you typed in LiftPrint and ones from Health Connect. Your own entry wins on the same day.', READING_NOTE],
  body_fat_pct: [READING_NOTE, 'Home scales and watches estimate body fat roughly. Follow the direction over weeks, not one number.'],
  vo2max: [READING_NOTE, 'VO2 max is your watch\'s estimate of aerobic fitness. It changes slowly.'],
  active_kcal: ACTIVE_KCAL_WHY,
};
