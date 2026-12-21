/**
 * One view of the movements for every screen: the built-in MOVEMENTS plus each custom exercise
 * that joined one (exercises.movement_id + exercises.axis_values, schema v14) as one more way.
 * Search, the way chooser, the way chip, the sibling-grip hint and "Similar to" all read ways from
 * a MovementView, never from MOVEMENTS directly, so a joined custom shows up everywhere at once.
 *
 * Stored joins are read only through customWay(), which never throws: a row it can't make sense
 * of (unknown movement, bad JSON, a combination that already exists) just isn't joined.
 */
import { movementById, MOVEMENTS, wayLabel, type Axis, type Movement, type MovementWay } from '@/data/exercises';
import { chipLabel, NONE, valueOn, type ChooserWay } from '@/lib/wayChooser';

/** The columns a join needs (ExerciseRow has them). */
export interface JoinRow {
  id: string;
  name: string;
  is_custom: number;
  archived: number;
  movement_id: string | null;
  axis_values: string | null;
}

/** A custom exercise's place in a movement: axis id → value, absent axes left out. */
export interface ExerciseWay {
  movementId: string;
  values: Record<string, string>;
}

/** The longest typed ("Other…") axis value. */
export const MAX_VALUE_LENGTH = 30;

/** Trimmed, inner spaces collapsed. */
export const cleanValue = (v: string): string => v.trim().replace(/\s+/g, ' ');

/**
 * A value as this axis stores it: the existing spelling when it matches one case-insensitively
 * ("cable" → "Cable"), NONE when it names the absent chip ("Standard" on an axis with no base),
 * else the cleaned text. Blank → NONE.
 */
export function canonicalValue(axis: Axis, raw: string): string {
  const v = cleanValue(raw);
  if (!v) return NONE;
  const lower = v.toLowerCase();
  const known = axis.values.find((x) => x.toLowerCase() === lower);
  if (known) return known;
  const hasNoneChip = !(axis.base && axis.values.includes(axis.base));
  if (hasNoneChip && chipLabel(axis, NONE).toLowerCase() === lower) return NONE;
  return v;
}

/**
 * The values to store for a way of `movement`: only the movement's own axes, each canonical, NONE
 * (absent) left out. Values the movement doesn't have on an axis are kept: they are typed values.
 */
export function normaliseValues(movement: { axes: readonly Axis[] }, values: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const axis of movement.axes) {
    const raw = values[axis.id];
    if (typeof raw !== 'string') continue;
    const v = canonicalValue(axis, raw);
    if (v !== NONE) out[axis.id] = v;
  }
  return out;
}

/**
 * The way of `movement` that is the same combination as `values` (compared as the chooser shows
 * them: an absent axis is its base, case ignored), leaving out `excludeId`; null if none.
 */
export function sameWay<W extends ChooserWay>(
  movement: { axes: readonly Axis[]; options: readonly W[] },
  values: Readonly<Record<string, string>>,
  excludeId?: string,
): W | null {
  const key = (w: ChooserWay) => movement.axes.map((a) => valueOn(w, a).toLowerCase()).join('\u0000');
  const mine = key({ id: '', values });
  return movement.options.find((o) => o.id !== excludeId && key(o) === mine) ?? null;
}

/**
 * Where a custom exercise sits, or null: a seed, a row that never joined, an unknown movement id,
 * JSON that won't parse or isn't an object. Never throws. Axes the movement doesn't have and
 * non-text values are dropped.
 */
export function customWay(row: Pick<JoinRow, 'is_custom' | 'movement_id' | 'axis_values'>): ExerciseWay | null {
  try {
    if (!row.is_custom || typeof row.movement_id !== 'string' || typeof row.axis_values !== 'string') return null;
    const movement = movementById(row.movement_id);
    if (!movement) return null;
    const parsed: unknown = JSON.parse(row.axis_values);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const strings: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string') strings[k] = v.slice(0, MAX_VALUE_LENGTH);
    }
    return { movementId: movement.id, values: normaliseValues(movement, strings) };
  } catch {
    return null;
  }
}

const copyAxes = (axes: readonly Axis[]): Axis[] => axes.map((a) => ({ ...a, values: [...a.values] }));

/**
 * MOVEMENTS plus each joined, non-archived custom as a way (its exercise id, values and derived
 * label). Typed values are appended to their axis (spelled as the first custom typed them). A
 * custom that is the same combination as an earlier way isn't joined: the chooser couldn't tell
 * them apart. When no custom joins, this returns MOVEMENTS itself (and a movement no custom
 * joined is the built-in object), so the built-in view and its caches are shared.
 */
export function buildMovements(rows: readonly JoinRow[]): readonly Movement[] {
  const byMovement = new Map<string, { row: JoinRow; way: ExerciseWay }[]>();
  for (const row of rows) {
    if (row.archived) continue;
    const way = customWay(row);
    if (!way) continue;
    const list = byMovement.get(way.movementId);
    if (list) list.push({ row, way });
    else byMovement.set(way.movementId, [{ row, way }]);
  }
  if (byMovement.size === 0) return MOVEMENTS;
  let changed = false;
  const out = MOVEMENTS.map((seed): Movement => {
    const customs = byMovement.get(seed.id);
    if (!customs) return seed;
    const movement: Movement = { id: seed.id, name: seed.name, axes: copyAxes(seed.axes), options: [...seed.options] };
    const sorted = [...customs].sort((a, b) => a.row.name.localeCompare(b.row.name) || a.row.id.localeCompare(b.row.id));
    for (const { row, way } of sorted) {
      const values = normaliseValues(movement, way.values);
      if (sameWay(movement, values)) continue;
      for (const axis of movement.axes) {
        const v = values[axis.id];
        if (v !== undefined && !axis.values.includes(v)) axis.values.push(v);
      }
      movement.options.push({ slug: null, id: row.id, values, label: '' });
    }
    if (movement.options.length === seed.options.length) return seed;
    changed = true;
    // Labels after every typed value is in, so they all read the same way.
    movement.options = movement.options.map((o) =>
      o.slug === null ? { ...o, label: wayLabel(movement.axes, o.values) || chipLabel(movement.axes[0], NONE) } : o,
    );
    return movement;
  });
  return changed ? out : MOVEMENTS;
}

/** Lookups over one set of movements (built-in, or built-in plus joined customs). */
export interface MovementView {
  movements: readonly Movement[];
  /** A movement by its permanent id. */
  movement(id: string): Movement | undefined;
  /** The movement and way an exercise is; null outside every movement. */
  wayOf(exerciseId: string): { movement: Movement; way: MovementWay } | null;
  /** Exercise ids of the same movement in other ways ("Similar to" ranks them first). */
  variantIds(exerciseId: string): string[];
}

function makeView(movements: readonly Movement[]): MovementView {
  const byId = new Map(movements.map((m) => [m.id, m]));
  const ways = new Map<string, { movement: Movement; way: MovementWay }>();
  for (const m of movements) for (const w of m.options) ways.set(w.id, { movement: m, way: w });
  return {
    movements,
    movement: (id) => byId.get(id),
    wayOf: (exerciseId) => ways.get(exerciseId) ?? null,
    variantIds: (exerciseId) => {
      const mine = ways.get(exerciseId);
      return mine ? mine.movement.options.map((o) => o.id).filter((id) => id !== exerciseId) : [];
    },
  };
}

/** The built-in movements only: the default wherever no custom rows are loaded (and in tests). */
export const SEED_VIEW: MovementView = makeView(MOVEMENTS);

/**
 * Keyed on the rows array: the same list gives the same view object, so the search's per-view
 * cache and React memos stay valid until the list is reloaded.
 */
const VIEWS = new WeakMap<readonly JoinRow[], MovementView>();

/** The view for these exercise rows (any rows: only joined, non-archived customs count). */
export function movementView(rows: readonly JoinRow[]): MovementView {
  const cached = VIEWS.get(rows);
  if (cached) return cached;
  const movements = buildMovements(rows);
  const view = movements === MOVEMENTS ? SEED_VIEW : makeView(movements);
  VIEWS.set(rows, view);
  return view;
}
