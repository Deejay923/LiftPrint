import { normaliseBarcode } from '../barcode';

import { searchWords } from './text';
import { onlineKey, type LiveSourceId, type OnlineFood } from './types';

const completeness = (f: OnlineFood) => (f.fiber != null ? 1 : 0) + (f.servings.length > 0 ? 1 : 0) + (f.protein + f.carbs + f.fat > 0 ? 1 : 0);

/** Which of two copies of one product to show: USDA's (manufacturer data) when both are as complete, else the fuller. */
function better(a: OnlineFood, b: OnlineFood): OnlineFood {
  const ca = completeness(a);
  const cb = completeness(b);
  if (ca !== cb) return ca > cb ? a : b;
  return a.source === 'usda' ? a : b.source === 'usda' ? b : a;
}

/**
 * One row per barcode across sources ("USDA · also on Open Food Facts"). Foods without a barcode
 * are never merged: matching by name is noisy and would silently pick the wrong food.
 */
export function dedupeByBarcode(foods: readonly OnlineFood[]): OnlineFood[] {
  const out: OnlineFood[] = [];
  const byCode = new Map<string, number>();
  for (const f of foods) {
    const code = normaliseBarcode(f.barcode);
    const at = code ? byCode.get(code) : undefined;
    if (at == null) {
      if (code) byCode.set(code, out.length);
      out.push(f);
      continue;
    }
    const kept = out[at];
    if (kept.source === f.source) continue; // the same source listing it twice
    const winner = better(kept, f);
    const loser = winner === kept ? f : kept;
    out[at] = { ...winner, alsoOn: [...new Set([...(winner.alsoOn ?? []), ...(loser.alsoOn ?? []), loser.source as LiveSourceId])] }; // only live sources are merged
  }
  return out;
}

/** Share of the query's words found in the food's brand + name (0..1). */
export function matchScore(f: Pick<OnlineFood, 'name' | 'brand'>, query: string): number {
  const q = searchWords(query);
  if (q.length === 0) return 0;
  const hay = searchWords(`${f.brand ?? ''} ${f.name}`);
  const hit = q.filter((t) => hay.some((h) => h === t || h.startsWith(t))).length;
  return hit / q.length;
}

/** Best name match first, then fuller data; ties keep the sources' own order. */
export function rankOnline(foods: readonly OnlineFood[], query: string): OnlineFood[] {
  return foods
    .map((f, i) => ({ f, i, s: matchScore(f, query), c: completeness(f) }))
    .sort((a, b) => b.s - a.s || b.c - a.c || a.i - b.i)
    .map((x) => x.f);
}

/** Merged, ranked online results without the foods you already have saved locally. */
export function mergeOnline(
  groups: readonly (readonly OnlineFood[])[],
  query: string,
  have: ReadonlySet<string> = new Set(),
): OnlineFood[] {
  const flat = groups.flat().filter((f) => !have.has(onlineKey(f)));
  return rankOnline(dedupeByBarcode(flat), query);
}
