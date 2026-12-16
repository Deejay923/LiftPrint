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
