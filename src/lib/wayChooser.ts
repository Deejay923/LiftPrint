/**
 * The way chooser's state, as pure functions (no React): which chips show, which are available,
 * and what a tap does. A "way" is one exercise of a movement (see data/exercises/movements.ts),
 * keyed by its exercise id so custom ways can join later; `values` is the current chip selection,
 * one entry per axis of the movement.
 *
 * Many ways leave an axis out (a machine row has no grip). Absent counts as a real chip value:
 * the axis' plain `base` value when it is one of its values (an Incline press with no angle is
 * at Incline), else NONE, labelled "Standard".
 */
import { STANDARD, type Axis } from '@/data/exercises';

/** The value a way has on an axis it leaves out (and no base stands in). */
export const NONE = '';

export type Values = Record<string, string>;

/** What the chooser needs of a movement: its axes in order. */
export interface ChooserMovement {
  axes: readonly Axis[];
}

/** What the chooser needs of a way: its exercise id and the values it names. */
export interface ChooserWay {
  id: string;
  values: Readonly<Record<string, string>>;
}

export interface ChipView {
  value: string;
  label: string;
  /** selected: the current pick; available: some way has it with every other picked value; greyed: none does (a tap switches the others). */
  state: 'selected' | 'available' | 'greyed';
}

export interface AxisView {
  axis: Axis;
  chips: ChipView[];
}

/** What a way that leaves `axis` out has there: the base when it is one of the axis' values, else NONE (the "Standard" chip). */
export const absentValue = (axis: Axis): string => (axis.base && axis.values.includes(axis.base) ? axis.base : NONE);

/** A way's value on an axis, absent ones as absentValue. */
export const valueOn = (way: ChooserWay, axis: Axis): string => way.values[axis.id] ?? absentValue(axis);

/** A way's values on every axis of the movement. */
export function valuesOf(movement: ChooserMovement, way: ChooserWay): Values {
  return Object.fromEntries(movement.axes.map((a) => [a.id, valueOn(way, a)]));
}

/** A chip's text: the value, or for NONE the axis base, else "Standard". */
export const chipLabel = (axis: Axis, value: string): string => (value === NONE ? (axis.base ?? STANDARD) : value);

/** The item in `items` done most recently per `lastDone` (id → time), or null when none was done. */
export function mostRecent<T extends { id: string }>(items: readonly T[], lastDone: ReadonlyMap<string, number>): T | null {
  let best: T | null = null;
  let at = -Infinity;
  for (const it of items) {
    const t = lastDone.get(it.id);
    if (t !== undefined && t > at) {
      best = it;
      at = t;
    }
  }
  return best;
}

/** The way with exactly these values, or null. */
export function findWay<W extends ChooserWay>(movement: ChooserMovement, ways: readonly W[], values: Values): W | null {
  return ways.find((w) => movement.axes.every((a) => valueOn(w, a) === values[a.id])) ?? null;
}

/** Axes with 2+ different values among `ways`: a scoped row hides the axes it has already settled. */
export function shownAxes(movement: ChooserMovement, ways: readonly ChooserWay[]): Axis[] {
  return movement.axes.filter((a) => new Set(ways.map((w) => valueOn(w, a))).size >= 2);
}

/**
 * The way among `candidates` closest to `wanted`: most axes equal; on a tie the way that matches
 * on the earlier axis; then the order of `candidates`.
 */
function closest<W extends ChooserWay>(movement: ChooserMovement, candidates: readonly W[], wanted: Values): W {
  const score = (w: W) => movement.axes.map((a) => (valueOn(w, a) === wanted[a.id] ? 1 : 0));
  const total = (v: number[]) => v.reduce((n, x) => n + x, 0);
  let best = candidates[0];
  let bestScore = score(best);
  for (const w of candidates.slice(1)) {
    const s = score(w);
    let better = total(s) > total(bestScore);
    if (total(s) === total(bestScore)) {
      const i = s.findIndex((x, k) => x !== bestScore[k]);
      better = i >= 0 && s[i] > bestScore[i];
    }
    if (better) {
      best = w;
      bestScore = s;
    }
  }
  return best;
}

/**
 * The values the sheet opens with: the last-done way among `ways` (else the first), with `preset`
 * (axis id → value the search named) on top. Always the values of a way that exists.
 * `lastDone` is exercise id → last done time.
 */
export function initialValues(
  movement: ChooserMovement,
  ways: readonly ChooserWay[],
  preset: Readonly<Record<string, string>>,
  lastDone: ReadonlyMap<string, number> = new Map(),
): Values {
  const start = mostRecent(ways, lastDone) ?? ways[0];
  const presetOn = movement.axes.filter((a) => preset[a.id] !== undefined);
  const fits = ways.filter((w) => presetOn.every((a) => valueOn(w, a) === preset[a.id]));
  return valuesOf(movement, closest(movement, fits.length ? fits : ways, { ...valuesOf(movement, start), ...preset }));
}

/** Every chip of every shown axis with its state, for the current `values`. */
export function chipState(movement: ChooserMovement, ways: readonly ChooserWay[], values: Values): AxisView[] {
  return shownAxes(movement, ways).map((axis) => {
    const present = new Set(ways.map((w) => valueOn(w, axis)));
    const chips = [NONE, ...axis.values]
      .filter((v) => present.has(v))
      .map((value): ChipView => {
        const state: ChipView['state'] =
          values[axis.id] === value
            ? 'selected'
            : findWay(movement, ways, { ...values, [axis.id]: value })
              ? 'available'
              : 'greyed';
        return { value, label: chipLabel(axis, value), state };
      });
    return { axis, chips };
  });
}

/**
 * Tap a chip. If a way has the new value together with the other picked values, that is it;
 * otherwise the way that has this value and keeps the most of the other chips (earlier axes first).
 */
export function pick(movement: ChooserMovement, ways: readonly ChooserWay[], values: Values, axisId: string, value: string): Values {
  const axis = movement.axes.find((a) => a.id === axisId);
  const candidates = axis ? ways.filter((w) => valueOn(w, axis) === value) : [];
  if (!candidates.length) return values;
  return valuesOf(movement, closest(movement, candidates, { ...values, [axisId]: value }));
}

/** Axes that split history by grip or handle: a sibling on another grip is only a hint, never previous-set numbers. */
export const GRIP_AXES: readonly string[] = ['grip', 'handle'];

/**
 * Ways of the movement that match `way` on every axis except grip/handle, and differ there
 * ("Lat Pulldown (Cable)" for the close-grip one). Empty when the movement has no grip axis.
 */
export function siblingGrips<W extends ChooserWay>(movement: ChooserMovement, ways: readonly W[], way: ChooserWay): W[] {
  const grips = movement.axes.filter((a) => GRIP_AXES.includes(a.id));
  if (!grips.length) return [];
  const rest = movement.axes.filter((a) => !GRIP_AXES.includes(a.id));
  return ways.filter(
    (o) => o.id !== way.id && rest.every((a) => valueOn(o, a) === valueOn(way, a)) && grips.some((a) => valueOn(o, a) !== valueOn(way, a)),
  );
}
