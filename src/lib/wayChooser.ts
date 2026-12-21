/**
 * The way chooser's state, as pure functions (no React): which chips show, which are available,
 * and what a tap does. A "way" is one exercise of a movement (see data/exercises/movements.ts);
 * `values` is the current chip selection, one entry per axis of the movement.
 *
 * Many ways leave an axis out (a machine row has no grip). Absent counts as a real chip value:
 * the axis' plain `base` value when it has one ("Both arms"), else NONE, labelled "Standard".
 */
import { seedExerciseId, type Axis, type Movement, type MovementWay } from '@/data/exercises';

/** The value a way has on an axis it leaves out. */
export const NONE = '';

export type Values = Record<string, string>;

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

/**
 * A way's value on an axis. A way that leaves out an axis whose plain value (`base`) is one of its
 * values has that plain value ("Incline press" with no angle is at the base, Incline); an axis
 * with no base keeps NONE, shown as "Standard".
 */
const valueOn = (way: MovementWay, axis: Axis): string => way.values[axis.id] ?? (axis.base && axis.values.includes(axis.base) ? axis.base : NONE);

/** A way's values on every axis of the movement, absent ones as NONE. */
export function valuesOf(movement: Movement, way: MovementWay): Values {
  return Object.fromEntries(movement.axes.map((a) => [a.id, valueOn(way, a)]));
}

const labelOf = (axis: Axis, value: string): string => (value === NONE ? (axis.base ?? 'Standard') : value);

/** The way with exactly these values, or null. */
export function findWay(movement: Movement, ways: readonly MovementWay[], values: Values): MovementWay | null {
  return ways.find((w) => movement.axes.every((a) => valueOn(w, a) === values[a.id])) ?? null;
}

/** Axes with 2+ different values among `ways`: a scoped row hides the axes it has already settled. */
export function shownAxes(movement: Movement, ways: readonly MovementWay[]): Axis[] {
  return movement.axes.filter((a) => new Set(ways.map((w) => valueOn(w, a))).size >= 2);
}

/**
 * The way among `candidates` closest to `wanted`: most axes equal; on a tie the way that matches
 * on the earlier axis; then the movement's own order.
 */
function closest(movement: Movement, candidates: readonly MovementWay[], wanted: Values): MovementWay {
  const score = (w: MovementWay) => movement.axes.map((a) => (valueOn(w, a) === wanted[a.id] ? 1 : 0));
  let best = candidates[0];
  let bestScore = score(best);
  const total = (v: number[]) => v.reduce((n, x) => n + x, 0);
  for (const w of candidates.slice(1)) {
    const s = score(w);
    let better = total(s) > total(bestScore);
    if (total(s) === total(bestScore)) {
      for (let i = 0; i < s.length; i++) {
        if (s[i] !== bestScore[i]) {
          better = s[i] > bestScore[i];
          break;
        }
      }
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
  movement: Movement,
  ways: readonly MovementWay[],
  preset: Readonly<Record<string, string>>,
  lastDone: ReadonlyMap<string, number> = new Map(),
): Values {
  let base = ways[0];
  let at = -Infinity;
  for (const w of ways) {
    const t = lastDone.get(seedExerciseId(w.slug));
    if (t !== undefined && t > at) {
      base = w;
      at = t;
    }
  }
  const wanted = { ...valuesOf(movement, base), ...preset };
  const fits = ways.filter((w) => Object.entries(preset).every(([id, v]) => valueOn(w, movement.axes.find((a) => a.id === id)!) === v));
  return valuesOf(movement, closest(movement, fits.length ? fits : ways, wanted));
}

/** Every chip of every shown axis with its state, for the current `values`. */
export function chipState(movement: Movement, ways: readonly MovementWay[], values: Values): AxisView[] {
  return shownAxes(movement, ways).map((axis) => {
    const present = new Set(ways.map((w) => valueOn(w, axis)));
    const order = [NONE, ...axis.values].filter((v) => present.has(v));
    const chips = order.map((value): ChipView => {
      const state: ChipView['state'] =
        values[axis.id] === value
          ? 'selected'
          : ways.some((w) => movement.axes.every((a) => valueOn(w, a) === (a.id === axis.id ? value : values[a.id])))
            ? 'available'
            : 'greyed';
      return { value, label: labelOf(axis, value), state };
    });
    return { axis, chips };
  });
}

/**
 * Tap a chip. If a way has the new value together with the other picked values, that is it;
 * otherwise the way that has this value and keeps the most of the other chips (earlier axes first).
 */
export function pick(movement: Movement, ways: readonly MovementWay[], values: Values, axisId: string, value: string): Values {
  const axis = movement.axes.find((a) => a.id === axisId);
  const candidates = axis ? ways.filter((w) => valueOn(w, axis) === value) : [];
  if (!candidates.length) return values;
  return valuesOf(movement, closest(movement, candidates, { ...values, [axisId]: value }));
}
