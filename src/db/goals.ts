import { addDays, nowIso, toLocalDate } from '@/lib/dates';

import type { Db } from './types';

export interface Goals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface GoalRow extends Goals {
  date: string;
}

/**
 * Notes the goals in force from `date` on. One row per date: a second change on the same day
 * overwrites the first. Does nothing if the latest row already holds these numbers.
 */
export async function recordGoals(db: Db, goals: Goals, date: string = toLocalDate()): Promise<void> {
  const latest = await db.getFirstAsync<GoalRow>(
    `SELECT date, kcal, protein, carbs, fat FROM goal_history WHERE date <= ? ORDER BY date DESC LIMIT 1`,
    date,
  );
  if (
    latest &&
    latest.kcal === goals.kcal &&
    latest.protein === goals.protein &&
    latest.carbs === goals.carbs &&
    latest.fat === goals.fat
  ) {
    return;
  }
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO goal_history (date, kcal, protein, carbs, fat, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET kcal = excluded.kcal, protein = excluded.protein,
       carbs = excluded.carbs, fat = excluded.fat, updated_at = excluded.updated_at`,
    date,
    goals.kcal,
    goals.protein,
    goals.carbs,
    goals.fat,
    now,
    now,
  );
}

/** The goals in force on `date`: the latest row on or before it, else the earliest row, else `fallback`. */
export async function goalsOn(db: Db, date: string, fallback: Goals): Promise<Goals> {
  const row =
    (await db.getFirstAsync<GoalRow>(
      `SELECT date, kcal, protein, carbs, fat FROM goal_history WHERE date <= ? ORDER BY date DESC LIMIT 1`,
      date,
    )) ??
    (await db.getFirstAsync<GoalRow>(
      `SELECT date, kcal, protein, carbs, fat FROM goal_history ORDER BY date ASC LIMIT 1`,
    ));
  return row ? pick(row) : fallback;
}

/** The goals for each date from..to (inclusive), as a map. Dates before the first row use the first row. */
export async function goalsForRange(
  db: Db,
  from: string,
  to: string,
  fallback: Goals,
): Promise<Record<string, Goals>> {
  const rows = await db.getAllAsync<GoalRow>(
    `SELECT date, kcal, protein, carbs, fat FROM goal_history ORDER BY date ASC`,
  );
  return goalsByDate(rows, from, to, fallback);
}

/** Pure part of goalsForRange (also used by tests and the charts). */
export function goalsByDate(
  rows: readonly GoalRow[],
  from: string,
  to: string,
  fallback: Goals,
): Record<string, Goals> {
  const out: Record<string, Goals> = {};
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  let i = 0;
  let current: Goals = sorted.length > 0 ? pick(sorted[0]) : fallback;
  // Dates are YYYY-MM-DD, so string comparison orders them.
  let d = from;
  while (d <= to) {
    while (i < sorted.length && sorted[i].date <= d) {
      current = pick(sorted[i]);
      i++;
    }
    out[d] = current;
    d = addDays(d, 1);
  }
  return out;
}

function pick(r: Goals): Goals {
  return { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat };
}
