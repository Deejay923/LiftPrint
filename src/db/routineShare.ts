/**
 * Reads routines into a shareable pack and writes a received pack in as new routines. An import
 * never overwrites: every routine arrives as a new copy named "<name> (from <sender>)", and a
 * custom exercise or scheme the pack carries is created only if none of that name exists here.
 */
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import {
  decodePack,
  encodePack,
  type Pack,
  type PackCustomExercise,
  type PackScheme,
  type PackSet,
} from '@/lib/routineShare';
import { nowIso } from '@/lib/dates';
import { runInTransaction } from './tx';
import { customWay, type ExerciseWay } from '@/lib/movementView';
import { BUILTIN_SCHEMES } from '@/lib/schemes';

import { createCustomExercise, getExercise, resolveExerciseWay, WayError } from './exercises';
import { draftFromRoutine, getRoutine, validateDraft, writeRoutine, type DraftSet, type RoutineDraft } from './routines';
import { getScheme, listCustomSchemes, saveScheme } from './schemes';
import type { Db } from './types';

const SEED_SLUGS = new Set(SEED_EXERCISES.map((e) => e.slug));

const toPackSet = (s: DraftSet): PackSet => ({
  type: s.type,
  rep_min: s.rep_min,
  rep_max: s.rep_max,
  to_failure: s.to_failure,
  rir: s.rir ?? null,
  rest_after_s: s.rest_after_s,
  target_duration_s: s.target_duration_s ?? null,
});

/** The routines with the given ids as a pack (ids that no longer exist are left out). */
export async function buildPack(db: Db, routineIds: readonly string[], from: string | null): Promise<Pack> {
  const exercises: PackCustomExercise[] = [];
  const exIndex = new Map<string, number>();
  const schemes: PackScheme[] = [];
  const schemeIndex = new Map<string, number>();
  const routines: Pack['routines'] = [];

  for (const id of routineIds) {
    const full = await getRoutine(db, id);
    if (!full) continue;
    const draft = draftFromRoutine(full);
    const x: Pack['routines'][number]['x'] = [];
    for (const d of draft.exercises) {
      const row = full.exercises.find((e) => e.exercise.id === d.exercise_id)?.exercise ?? (await getExercise(db, d.exercise_id));
      if (!row) continue;
      let e: string | number;
      if (!row.is_custom && row.id.startsWith('seed:')) e = row.id.slice('seed:'.length);
      else {
        if (!exIndex.has(row.id)) {
          exIndex.set(row.id, exercises.length);
          const way = customWay(row);
          exercises.push({
            name: row.name,
            muscle: row.primary_muscle,
            equipment: row.equipment,
            log_type: row.log_type,
            load_type: row.load_type,
            compound: Boolean(row.compound_override ?? row.is_compound),
            one_side: Boolean(row.unilateral_override ?? row.is_unilateral),
            ...(way ? { movement: way.movementId, values: way.values } : {}),
          });
        }
        e = exIndex.get(row.id)!;
      }
      let c: string | number | null = null;
      if (d.scheme_id) {
        if (BUILTIN_SCHEMES.some((s) => s.id === d.scheme_id)) c = d.scheme_id;
        else {
          const sch = await getScheme(db, d.scheme_id);
          if (sch) {
            if (!schemeIndex.has(sch.id)) {
              schemeIndex.set(sch.id, schemes.length);
              schemes.push({ name: sch.name, note: sch.note ?? null, sets: sch.sets.map((x) => ({ type: x.type, rep_min: x.rep_min, rep_max: x.rep_max, to_failure: x.to_failure, rir: x.rir ?? null, rest_after_s: x.rest_after_s, target_duration_s: null })) });
            }
            c = schemeIndex.get(sch.id)!;
          }
        }
      }
      x.push({ e, notes: d.notes, c, s: d.sets.map(toPackSet) });
    }
    routines.push({ name: full.routine.name, notes: full.routine.notes, x });
  }
  return { v: 1, from: from?.trim() || null, routines, exercises, schemes };
}

export async function packCode(db: Db, routineIds: readonly string[], from: string | null): Promise<{ pack: Pack; code: string }> {
  const pack = await buildPack(db, routineIds, from);
  return { pack, code: encodePack(pack) };
}

export interface ImportOutcome {
  routines: number;
  /** Exercises in the pack this app doesn't know (a newer built-in), left out of their routines. */
  skippedExercises: number;
}

/** Adds every routine in the pack as a new routine. Returns what happened. */
export async function importPack(db: Db, input: string | Pack): Promise<ImportOutcome> {
  const pack = typeof input === 'string' ? decodePack(input) : input;
  let routines = 0;
  let skipped = 0;
  await runInTransaction(db, async () => {
    // Custom exercises: reuse one of the same name, else create it.
    const exIds: string[] = [];
    for (const e of pack.exercises) {
      const clash = await db.getFirstAsync<{ id: string }>(`SELECT id FROM exercises WHERE name = ? COLLATE NOCASE AND archived = 0`, e.name);
      if (clash) {
        exIds.push(clash.id);
        continue;
      }
      // Join its movement when this app has it and the way isn't taken here; a way problem never fails the import.
      let way: ExerciseWay | null = null;
      if (e.movement && e.values) {
        try {
          way = await resolveExerciseWay(db, { movementId: e.movement, values: e.values });
        } catch (err) {
          if (!(err instanceof WayError)) throw err;
        }
      }
      const row = await createCustomExercise(db, {
        name: e.name,
        primary_muscle: e.muscle,
        equipment: e.equipment,
        log_type: e.log_type,
        load_type: e.load_type,
        is_compound: e.compound,
        is_unilateral: e.one_side,
        way,
      });
      exIds.push(row.id);
    }
    // Custom schemes: same rule.
    const own = await listCustomSchemes(db);
    const schemeIds: string[] = [];
    for (const s of pack.schemes) {
      const same = own.find((o) => o.name.toLowerCase() === s.name.toLowerCase());
      if (same) {
        schemeIds.push(same.id);
        continue;
      }
      schemeIds.push(await saveScheme(db, { id: null, name: s.name, note: s.note, sets: s.sets.length ? s.sets : [{ type: 'working', rep_min: 8, rep_max: 12, to_failure: false, rir: null, rest_after_s: 90 }] }));
    }

    for (const r of pack.routines) {
      const exercises: RoutineDraft['exercises'] = [];
      for (const x of r.x) {
        const exercise_id = typeof x.e === 'number' ? exIds[x.e] : SEED_SLUGS.has(x.e) ? seedExerciseId(x.e) : undefined;
        if (!exercise_id || !(await getExercise(db, exercise_id))) {
          skipped++;
          continue;
        }
        const scheme_id = typeof x.c === 'number' ? (schemeIds[x.c] ?? null) : x.c && BUILTIN_SCHEMES.some((s) => s.id === x.c) ? x.c : null;
        const sets: DraftSet[] = x.s.length
          ? x.s.map((s) => ({ ...s }))
          : [{ type: 'working', rep_min: 8, rep_max: 12, to_failure: false, rir: null, rest_after_s: 90 }];
        exercises.push({ exercise_id, notes: x.notes, scheme_id, sets });
      }
      if (exercises.length === 0) continue;
      const name = pack.from ? `${r.name} (from ${pack.from})` : `${r.name} (shared)`;
      const draft: RoutineDraft = { id: null, name, notes: r.notes, folder: null, exercises };
      const problem = validateDraft(draft);
      if (problem) throw new Error(problem);
      await writeRoutine(db, draft, nowIso());
      routines++;
    }
  });
  return { routines, skippedExercises: skipped };
}
