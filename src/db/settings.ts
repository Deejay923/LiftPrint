import { nowIso } from '@/lib/dates';
import type { BodyProfile, Experience } from '@/lib/tdee';
import { DEFAULT_BAR, DEFAULT_PLATES } from '@/lib/plates';
import { DEFAULT_COMPOUND_SCHEME, DEFAULT_ISOLATION_SCHEME } from '@/lib/schemes';
import type { TipRule } from '@/lib/tips';
import type { HealthMetric } from '@/lib/healthCards';
import { DEFAULT_WEEKLY_TARGETS, mergeWeeklyTargets, type WeeklyTargets } from '@/lib/weeklyScore';
import type { WeightUnit } from '@/lib/units';

import { recordGoals } from './goals';
import { runInTransaction } from './tx';
import type { Db } from './types';

export interface Settings {
  onboarded: boolean;
  unit: WeightUnit;
  heightUnit: 'cm' | 'in';
  kcalGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  defaultRestSeconds: number;
  /** Before schemes (2b) these were the Profile rep range. Kept only as a fallback for old backups. */
  repMin: number;
  repMax: number;
  /** Scheme for new compound / isolation exercises (an exercise's own "always use" wins). */
  compoundSchemeId: string;
  isolationSchemeId: string;
  /** The coaching line above the next set. */
  guidedMode: boolean;
  /** Long-press F on a set to rate it 6–10 (RPE). Off by default. */
  rpeEnabled: boolean;
  /** Barbell weight and the plates available, per unit, for the plate calculator and warm-ups. */
  barWeight: Record<WeightUnit, number>;
  plates: Record<WeightUnit, number[]>;
  /** Exercise ids whose "to failure needs a spotter" note was dismissed. */
  dismissedCautions: string[];
  /** The user has opened a set's type menu once, so the "tap a set number" tip is retired. */
  setMenuTipSeen: boolean;
  /** 0 = Sunday, 1 = Monday */
  weekStart: number;
  /** The ongoing "workout in progress" notification with the live timer. */
  workoutNotification: boolean;
  /** The "rest is over" alert when the app is in the background. Each choice has its own channel. */
  restAlert: RestAlert;
  /** System follows the phone; light/dark force one palette. */
  appearance: Appearance;
  /** Which palette dark mode uses. Black is the original; Navy is opt-in. */
  darkStyle: DarkStyle;
  /** How long the user has been lifting; null = not answered. Tailors wording, never calories. */
  experience: Experience | null;
  /** Signed kg/week for lose/gain (null = the default pace). */
  goalPaceKgPerWeek: number | null;
  /** Optional goal weight, for the "you'd reach it around…" estimate. */
  goalWeightKg: number | null;
  /** One-time Today note after the gain default moved to a lean 0.25 lb/wk. */
  gainPaceNotice: boolean;
  /** 'kcalProtein' hides carbs and fat in the food diary (the goals are still stored). */
  nutritionMode: NutritionMode;
  /** Tips hidden for the day they were dismissed on (ids carry the subject, e.g. `stall:<exerciseId>`). */
  tipsDismissed: { date: string; ids: string[] };
  /** Tip rules the user switched off in Profile → Tips. */
  tipsOff: TipRule[];
  /** Weekly score targets (stage 7d). 0 = that row is off; workouts null = Auto. */
  weeklyTargets: WeeklyTargets;
  profile: BodyProfile | null;
  /** Health metrics the user hid: no card on Health and no chart on Progress. */
  healthHidden: HealthMetric[];
  /** The "more data available" prompt on the Health tab was answered (allow or not now). */
  healthMoreAsked: boolean;
  /** Watch workouts the user doesn't want counted in the weekly score: `title:Sauna` or `type:<n>`. */
  scoreExcludedSessions: string[];
}

export type NutritionMode = 'full' | 'kcalProtein';

export type RestAlert = 'sound' | 'vibrate' | 'off';
export type Appearance = 'system' | 'light' | 'dark';
export type DarkStyle = 'navy' | 'black';

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  unit: 'lb',
  heightUnit: 'in',
  kcalGoal: 2200,
  proteinGoal: 150,
  carbsGoal: 254,
  fatGoal: 65,
  defaultRestSeconds: 90,
  repMin: 8,
  repMax: 12,
  compoundSchemeId: DEFAULT_COMPOUND_SCHEME,
  isolationSchemeId: DEFAULT_ISOLATION_SCHEME,
  guidedMode: true,
  rpeEnabled: false,
  barWeight: DEFAULT_BAR,
  plates: DEFAULT_PLATES,
  dismissedCautions: [],
  setMenuTipSeen: false,
  weekStart: 1,
  workoutNotification: true,
  restAlert: 'sound',
  appearance: 'system',
  darkStyle: 'black',
  experience: null,
  goalPaceKgPerWeek: null,
  goalWeightKg: null,
  gainPaceNotice: false,
  nutritionMode: 'full',
  tipsDismissed: { date: '', ids: [] },
  tipsOff: [],
  weeklyTargets: DEFAULT_WEEKLY_TARGETS,
  profile: null,
  healthHidden: [],
  healthMoreAsked: false,
  scoreExcludedSessions: [],
};

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

export async function loadSettings(db: Db): Promise<Settings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings',
  );
  const result: Settings = { ...DEFAULT_SETTINGS };
  // Before restAlert there was an on/off restNotification (also in old backups).
  const legacy = rows.find((r) => r.key === 'restNotification');
  if (legacy && !rows.some((r) => r.key === 'restAlert')) {
    result.restAlert = legacy.value === 'false' ? 'off' : 'sound';
  }
  for (const { key, value } of rows) {
    if (!(KEYS as string[]).includes(key)) continue;
    try {
      (result as unknown as Record<string, unknown>)[key] = JSON.parse(value);
    } catch {
      // Corrupt value: keep the default rather than crash the app.
    }
  }
  // An old backup may hold a partial object: fill it key by key.
  result.weeklyTargets = mergeWeeklyTargets(result.weeklyTargets);
  return result;
}

export async function saveSettings(db: Db, patch: Partial<Settings>): Promise<void> {
  const now = nowIso();
  await runInTransaction(db, async () => {
    for (const [key, value] of Object.entries(patch)) {
      if (!(KEYS as string[]).includes(key)) continue;
      await db.runAsync(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        key,
        JSON.stringify(value),
        now,
      );
    }
    // Past days keep the goals they were set under (goal_history), so note every change here.
    if (['kcalGoal', 'proteinGoal', 'carbsGoal', 'fatGoal'].some((k) => k in patch)) {
      const g = await loadSettings(db);
      await recordGoals(db, { kcal: g.kcalGoal, protein: g.proteinGoal, carbs: g.carbsGoal, fat: g.fatGoal });
    }
  });
}
