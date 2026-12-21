/**
 * Sharing routines as text. A pack holds one or more routines (exercises, sets, rep ranges, rest,
 * schemes, notes; never weights or history) plus the custom exercises and schemes they use, so it
 * works for a friend's own install with no server. It travels as a code ("FP1." + compressed
 * base64) inside a fitnessapp://import link, or pasted by hand. Pure; src/db/routineShare.ts
 * reads and writes the database.
 */
import { strFromU8, strToU8, unzlibSync, zlibSync } from 'fflate';

import type { Equipment, Muscle } from '@/data/exercises';
import type { LoadType, LogType, SetType } from '@/db/types';

export const PACK_PREFIX = 'FP1.';
/** Past this many characters a link gets unwieldy in a message: share a file instead. */
export const MAX_LINK_CHARS = 6000;

export interface PackSet {
  type: SetType;
  rep_min: number | null;
  rep_max: number | null;
  to_failure: boolean;
  rir: number | null;
  rest_after_s: number | null;
  target_duration_s: number | null;
}

export interface PackExercise {
  /** A built-in exercise's slug, or an index into the pack's custom exercises. */
  e: string | number;
  notes: string | null;
  /** A built-in scheme's id, or an index into the pack's custom schemes. */
  c: string | number | null;
  s: PackSet[];
}

export interface PackRoutine {
  name: string;
  notes: string | null;
  x: PackExercise[];
}

export interface PackCustomExercise {
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  log_type: LogType;
  load_type: LoadType;
  compound: boolean;
  one_side: boolean;
  /**
   * The built-in movement it joined (its permanent id) and its values there. Optional within
   * v: 1: older apps ignore them, and a pack without them (or with a movement this app doesn't
   * have) imports the exercise unjoined.
   */
  movement?: string;
  values?: Record<string, string>;
}

export interface PackScheme {
  name: string;
  note: string | null;
  sets: PackSet[];
}

export interface Pack {
  v: 1;
  /** The sender's name, if they gave one. */
  from: string | null;
  routines: PackRoutine[];
  exercises: PackCustomExercise[];
  schemes: PackScheme[];
}

/* ───────── Base64url ───────── */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toB64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}

function fromB64(text: string): Uint8Array {
  const vals = [...text].map((ch) => B64.indexOf(ch));
  if (vals.some((v) => v < 0)) throw new Error('bad character');
  const out: number[] = [];
  for (let i = 0; i < vals.length; i += 4) {
    const n = (vals[i] << 18) | ((vals[i + 1] ?? 0) << 12) | ((vals[i + 2] ?? 0) << 6) | (vals[i + 3] ?? 0);
    out.push((n >> 16) & 255);
    if (i + 2 < vals.length) out.push((n >> 8) & 255);
    if (i + 3 < vals.length) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

/* ───────── Code ───────── */

export function encodePack(pack: Pack): string {
  return PACK_PREFIX + toB64(zlibSync(strToU8(JSON.stringify(pack)), { level: 9 }));
}

export class PackError extends Error {}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** A pack exercise's join, kept only when the movement is text and the values an object of text; else none. */
function cleanJoin(e: { movement?: unknown; values?: unknown }): Pick<PackCustomExercise, 'movement' | 'values'> {
  const m = str(e.movement);
  const v = e.values;
  if (!m || !v || typeof v !== 'object' || Array.isArray(v)) return {};
  const entries = Object.entries(v as Record<string, unknown>);
  if (!entries.every(([, x]) => typeof x === 'string')) return {};
  return { movement: m, values: Object.fromEntries(entries) as Record<string, string> };
}

/** Pulls the code out of whatever was pasted: a link, a message around the code, or the bare code. */
export function extractCode(text: string): string | null {
  const m = text.match(/FP1\.[A-Za-z0-9_-]+/);
  return m ? m[0] : null;
}

function cleanSet(v: unknown): PackSet {
  const s = (v ?? {}) as Record<string, unknown>;
  const type = s.type === 'warmup' || s.type === 'drop' || s.type === 'rest_pause' ? s.type : 'working';
  return {
    type,
    rep_min: num(s.rep_min),
    rep_max: num(s.rep_max),
    to_failure: s.to_failure === true,
    rir: num(s.rir),
    rest_after_s: num(s.rest_after_s),
    target_duration_s: num(s.target_duration_s),
  };
}

/** Decodes and checks a code. Throws PackError with a plain message for anything that isn't a routine pack. */
export function decodePack(input: string): Pack {
  const code = extractCode(input);
  if (!code) throw new PackError('That doesn’t look like a shared routine. Paste the whole link or code.');
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(unzlibSync(fromB64(code.slice(PACK_PREFIX.length)))));
  } catch {
    throw new PackError('That code is damaged or cut short. Ask for it again.');
  }
  const p = raw as Partial<Pack> | null;
  if (!p || p.v !== 1 || !Array.isArray(p.routines)) {
    throw new PackError('That code is from a newer version of the app. Update the app and try again.');
  }
  const exercises: PackCustomExercise[] = (Array.isArray(p.exercises) ? p.exercises : []).map((e) => ({
    name: str(e?.name) ?? 'Exercise',
    muscle: e.muscle,
    equipment: e.equipment,
    log_type: e.log_type,
    load_type: e.load_type,
    compound: e.compound === true,
    one_side: e.one_side === true,
    ...cleanJoin(e ?? {}),
  }));
  const schemes: PackScheme[] = (Array.isArray(p.schemes) ? p.schemes : []).map((s) => ({
    name: str(s?.name) ?? 'Scheme',
    note: str(s?.note),
    sets: (Array.isArray(s?.sets) ? s.sets : []).map(cleanSet),
  }));
  const routines: PackRoutine[] = p.routines.map((r) => ({
    name: str(r?.name) ?? 'Routine',
    notes: str(r?.notes),
    x: (Array.isArray(r?.x) ? r.x : []).map((x) => ({
      e: typeof x?.e === 'number' || typeof x?.e === 'string' ? x.e : '',
      notes: str(x?.notes),
      c: typeof x?.c === 'number' || typeof x?.c === 'string' ? x.c : null,
      s: (Array.isArray(x?.s) ? x.s : []).map(cleanSet),
    })),
  }));
  if (routines.length === 0) throw new PackError('That code has no routines in it.');
  return { v: 1, from: str(p.from), routines, exercises, schemes };
}

export const importLink = (code: string): string => `fitnessapp://import?code=${code}`;

/** What goes in the message: a short line, the link, and the code for pasting. */
export function shareMessage(pack: Pack, code: string): string {
  const names = pack.routines.map((r) => r.name).join(', ');
  const who = pack.from ? `${pack.from} shared` : 'Shared';
  return `${who} ${pack.routines.length === 1 ? 'a routine' : `${pack.routines.length} routines`} from Liftprint: ${names}\n\nOpen: ${importLink(code)}\n\nOr paste this code in Workout → Import: ${code}`;
}

/** "Push, Pull and 1 more" for the import preview. */
export function packSummary(pack: Pack): string {
  return pack.routines.map((r) => `${r.name} · ${r.x.length} ${r.x.length === 1 ? 'exercise' : 'exercises'}`).join('\n');
}
