import { findByBarcode } from '@/db/foods';
import type { Db } from '@/db/types';

import { SOURCES, failureMessage, failureOf, saveOnlineFood } from './index';
import type { OnlineSourceId } from './types';

export type BarcodeLookup =
  | { kind: 'found'; foodId: string; from: 'local' | OnlineSourceId }
  | { kind: 'notfound' }
  /** A source failed and nothing was found: the code may still exist there. */
  | { kind: 'error'; message: string };

/** Local foods (instant, offline) → Open Food Facts → USDA branded. The code must already be valid. */
export async function lookupBarcode(db: Db, code: string, signal?: AbortSignal): Promise<BarcodeLookup> {
  const local = await findByBarcode(db, code);
  if (local) return { kind: 'found', foodId: local.id, from: 'local' };
  const problems: string[] = [];
  for (const id of ['off', 'usda'] as const) {
    const source = SOURCES[id];
    try {
      const food = await source.lookupBarcode(code, signal);
      if (food) return { kind: 'found', foodId: await saveOnlineFood(db, food), from: id };
    } catch (e) {
      if (signal?.aborted) throw e;
      problems.push(failureMessage(source.label, failureOf(e)));
    }
  }
  return problems.length > 0 ? { kind: 'error', message: problems.join(' ') } : { kind: 'notfound' };
}
