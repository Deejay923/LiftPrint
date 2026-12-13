import { nowIso } from '@/lib/dates';
import type { BodyProfile } from '@/lib/tdee';
import type { WeightUnit } from '@/lib/units';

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
  repMin: number;
  repMax: number;
  /** 0 = Sunday, 1 = Monday */
  weekStart: number;
  /** The ongoing "workout in progress" notification with the live timer. */
  workoutNotification: boolean;
  /** The "rest is over" alert when the app is in the background. */
  restNotification: boolean;
  profile: BodyProfile | null;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  unit: 'lb',
  heightUnit: 'in',
  kcalGoal: 2200,
  proteinGoal: 150,
  carbsGoal: 230,
  fatGoal: 65,
  defaultRestSeconds: 90,
  repMin: 8,
  repMax: 12,
  weekStart: 1,
  workoutNotification: true,
  restNotification: true,
  profile: null,
};

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

export async function loadSettings(db: Db): Promise<Settings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings',
  );
  const result: Settings = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (!(KEYS as string[]).includes(key)) continue;
    try {
      (result as unknown as Record<string, unknown>)[key] = JSON.parse(value);
    } catch {
      // Corrupt value: keep the default rather than crash the app.
    }
  }
  return result;
}

export async function saveSettings(db: Db, patch: Partial<Settings>): Promise<void> {
  const now = nowIso();
  await db.withTransactionAsync(async () => {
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
  });
}
