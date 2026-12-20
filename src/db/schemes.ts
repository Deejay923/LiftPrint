/**
 * Set schemes in the database. Built-ins are defined in code (src/lib/schemes.ts) and mirrored
 * as rows only so foreign keys (exercises.default_scheme_id, *.scheme_id) can point at them;
 * their content always comes from code. Custom schemes are ordinary rows the user owns.
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { BUILTIN_SCHEMES, type Scheme, type SchemeSet } from '@/lib/schemes';

import type { Db } from './types';

interface SchemeRow {
  id: string;
  name: string;
  description: string | null;
  sets: string;
  is_builtin: number;
  position: number;
}

/** Built-in rows carry a fixed timestamp: their content is the code's, so backups stay identical. */
const BUILTIN_TS = '2026-12-13T00:00:00.000Z';

/** A built-in row whose description is this holds the user's edited sets; otherwise the code's sets apply. */
export const EDITED = 'edited';

/** Upserts the built-in rows. Cheap and idempotent: runs on every launch and after an import. */
export async function ensureBuiltinSchemes(db: Db): Promise<void> {
  const now = BUILTIN_TS;
  for (let i = 0; i < BUILTIN_SCHEMES.length; i++) {
    const s = BUILTIN_SCHEMES[i];
    await db.runAsync(
      `INSERT INTO set_schemes (id, name, description, sets, is_builtin, position, created_at, updated_at)
       VALUES (?, ?, NULL, ?, 1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, is_builtin = 1, position = excluded.position,
         sets = CASE WHEN set_schemes.description = '${EDITED}' THEN set_schemes.sets ELSE excluded.sets END,
         updated_at = CASE WHEN set_schemes.description = '${EDITED}' THEN set_schemes.updated_at ELSE excluded.updated_at END`,
      s.id,
      s.name,
      JSON.stringify(s.sets),
      i,
      now,
      now,
    );
  }
}

function parseSets(json: string): SchemeSet[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? (v as SchemeSet[]) : [];
  } catch {
    return [];
  }
}

function fromRow(r: SchemeRow): Scheme {
  return { id: r.id, name: r.name, builtin: false, sets: parseSets(r.sets), note: r.description };
}

export async function listCustomSchemes(db: Db): Promise<Scheme[]> {
  const rows = await db.getAllAsync<SchemeRow>(
    `SELECT * FROM set_schemes WHERE is_builtin = 0 ORDER BY position, name COLLATE NOCASE`,
  );
  return rows.map(fromRow);
}

/** The built-ins with the user's edits applied (`edited` set on those). */
async function listBuiltins(db: Db): Promise<Scheme[]> {
  const rows = await db.getAllAsync<SchemeRow>(`SELECT * FROM set_schemes WHERE is_builtin = 1 AND description = ?`, EDITED);
  return BUILTIN_SCHEMES.map((b) => {
    const row = rows.find((r) => r.id === b.id);
    const sets = row ? parseSets(row.sets) : [];
    return row && sets.length ? { ...b, sets, edited: true } : b;
  });
}

/** Built-ins first (in their fixed order), then the user's own. */
export async function listSchemes(db: Db): Promise<Scheme[]> {
  return [...(await listBuiltins(db)), ...(await listCustomSchemes(db))];
}

export async function getScheme(db: Db, id: string): Promise<Scheme | null> {
  if (BUILTIN_SCHEMES.some((s) => s.id === id)) return (await listBuiltins(db)).find((s) => s.id === id) ?? null;
  const row = await db.getFirstAsync<SchemeRow>(`SELECT * FROM set_schemes WHERE id = ? AND is_builtin = 0`, id);
  return row ? fromRow(row) : null;
}

export interface SchemeDraft {
  /** null for a new scheme. */
  id: string | null;
  name: string;
  note: string | null;
  sets: SchemeSet[];
}

export class SchemeValidationError extends Error {}

export function validateScheme(d: SchemeDraft): string | null {
  if (!d.name.trim()) return 'Give the scheme a name.';
  if (d.sets.length === 0) return 'Add at least one set.';
  if (!d.sets.some((s) => s.type !== 'warmup')) return 'Add at least one set that isn’t a warm-up.';
  for (const s of d.sets) {
    if (s.rep_min != null && s.rep_max != null && s.rep_min > s.rep_max) return 'A rep range has min above max.';
  }
  return null;
}

/** Inserts or updates a custom scheme. Built-ins can't be saved over. Returns its id. */
export async function saveScheme(db: Db, d: SchemeDraft): Promise<string> {
  const problem = validateScheme(d);
  if (problem) throw new SchemeValidationError(problem);
  const now = nowIso();
  const sets = JSON.stringify(d.sets.map(cleanSet));
  if (d.id && BUILTIN_SCHEMES.some((s) => s.id === d.id)) {
    // A built-in keeps its name and guide; only its sets change.
    await ensureBuiltinSchemes(db);
    await db.runAsync(`UPDATE set_schemes SET sets = ?, description = ?, updated_at = ? WHERE id = ? AND is_builtin = 1`, sets, EDITED, now, d.id);
    return d.id;
  }
  if (d.id) {
    await db.runAsync(
      `UPDATE set_schemes SET name = ?, description = ?, sets = ?, updated_at = ? WHERE id = ? AND is_builtin = 0`,
      d.name.trim(),
      d.note?.trim() || null,
      sets,
      now,
      d.id,
    );
    return d.id;
  }
  const id = newId();
  const r = await db.getFirstAsync<{ p: number | null }>(`SELECT MAX(position) AS p FROM set_schemes WHERE is_builtin = 0`);
  await db.runAsync(
    `INSERT INTO set_schemes (id, name, description, sets, is_builtin, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
    id,
    d.name.trim(),
    d.note?.trim() || null,
    sets,
    (r?.p ?? -1) + 1,
    now,
    now,
  );
  return id;
}

const cleanSet = (s: SchemeSet): SchemeSet => ({
  type: s.type,
  rep_min: s.rep_min,
  rep_max: s.rep_max,
  to_failure: Boolean(s.to_failure),
  rir: s.rir ?? null,
  rest_after_s: s.rest_after_s,
});

/**
 * Deletes a custom scheme. Exercises that "always use" it, and the labels on routines and
 * workouts, fall back to null (ON DELETE SET NULL); their planned sets were copied and stay.
 */
export async function deleteScheme(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM set_schemes WHERE id = ? AND is_builtin = 0`, id);
}

/** A custom copy of any scheme, named "<name> (copy)". Returns its id. */
export async function duplicateScheme(db: Db, id: string): Promise<string | null> {
  const s = await getScheme(db, id);
  if (!s) return null;
  return saveScheme(db, { id: null, name: `${s.name} (copy)`, note: s.note ?? s.guide?.summary ?? null, sets: s.sets });
}


/** Puts a built-in back to the sets it ships with. */
export async function resetBuiltinScheme(db: Db, id: string): Promise<void> {
  const b = BUILTIN_SCHEMES.find((s) => s.id === id);
  if (!b) return;
  await db.runAsync(`UPDATE set_schemes SET sets = ?, description = NULL, updated_at = ? WHERE id = ? AND is_builtin = 1`, JSON.stringify(b.sets), BUILTIN_TS, id);
}
