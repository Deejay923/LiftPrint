import { useMemo } from 'react';

import type { ScoreSettings } from '@/db/weeklyScore';
import { useSettings } from '@/state/SettingsContext';

/**
 * The settings the weekly score reads, as one object that only changes when one of them does, so a
 * loader that depends on it doesn't rerun when you dismiss a tip or change an unrelated setting.
 */
export function useScoreSettings(): ScoreSettings {
  const { settings: s } = useSettings();
  const { weekStart, weeklyTargets, kcalGoal, proteinGoal, carbsGoal, fatGoal, profile, goalPaceKgPerWeek, unit, scoreExcludedSessions } = s;
  return useMemo(
    () => ({ weekStart, weeklyTargets, kcalGoal, proteinGoal, carbsGoal, fatGoal, profile, goalPaceKgPerWeek, unit, scoreExcludedSessions }),
    [weekStart, weeklyTargets, kcalGoal, proteinGoal, carbsGoal, fatGoal, profile, goalPaceKgPerWeek, unit, scoreExcludedSessions],
  );
}
