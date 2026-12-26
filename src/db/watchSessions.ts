/**
 * Workouts a watch or another app logged in Health Connect (Samsung's "Sauna", a walk…). Copied in
 * so the weekly score and the Health tab can use them offline; Health Connect stays the source of
 * truth, so a session it no longer reports is deleted here too.
 */
import { nowIso, toLocalDate } from '@/lib/dates';

import { runInTransaction } from './tx';
import type { Db } from './types';

export interface WatchSession {
  id: string;
  /** Local day the session started on. */
  date: string;
  start_time: string;
  end_time: string;
  exercise_type: number;
  title: string | null;
  source: string | null;
  auto_recorded: number;
}

export interface WatchSessionInput {
  id: string;
  startTime: string;
  endTime: string;
  exerciseType: number;
  title: string | null;
  source: string | null;
  autoRecorded: boolean;
}

/**
 * Makes the stored sessions that start in [from, to] match what Health Connect returned: adds and
 * updates by id, deletes the rest. Returns how many rows changed.
 */
export async function syncWatchSessions(db: Db, from: string, to: string, sessions: readonly WatchSessionInput[]): Promise<number> {
  let changed = 0;
  await runInTransaction(db, async () => {
    const keep = new Set<string>();
    for (const s of sessions) {
      const date = toLocalDate(new Date(s.startTime));
      if (date < from || date > to) continue;
      keep.add(s.id);
      const old = await db.getFirstAsync<WatchSession>(`SELECT * FROM watch_sessions WHERE id = ?`, s.id);
      const same =
        old &&
        old.date === date &&
        old.start_time === s.startTime &&
        old.end_time === s.endTime &&
        old.exercise_type === s.exerciseType &&
        old.title === s.title &&
        old.source === s.source &&
        old.auto_recorded === (s.autoRecorded ? 1 : 0);
      if (same) continue;
      const now = nowIso();
      await db.runAsync(
        `INSERT INTO watch_sessions (id, date, start_time, end_time, exercise_type, title, source, auto_recorded, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET date = excluded.date, start_time = excluded.start_time, end_time = excluded.end_time,
           exercise_type = excluded.exercise_type, title = excluded.title, source = excluded.source,
           auto_recorded = excluded.auto_recorded, updated_at = excluded.updated_at`,
        s.id, date, s.startTime, s.endTime, s.exerciseType, s.title, s.source, s.autoRecorded ? 1 : 0, now, now,
      );
      changed++;
    }
    const stored = await db.getAllAsync<{ id: string }>(`SELECT id FROM watch_sessions WHERE date >= ? AND date <= ?`, from, to);
    for (const r of stored) {
      if (keep.has(r.id)) continue;
      await db.runAsync(`DELETE FROM watch_sessions WHERE id = ?`, r.id);
      changed++;
    }
  });
  return changed;
}

/** Sessions that started from..to (inclusive), oldest first. */
export async function listWatchSessions(db: Db, from: string, to: string): Promise<WatchSession[]> {
  return db.getAllAsync<WatchSession>(`SELECT * FROM watch_sessions WHERE date >= ? AND date <= ? ORDER BY start_time`, from, to);
}
