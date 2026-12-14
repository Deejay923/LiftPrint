import { upsertOnlineFood } from '@/db/foods';
import type { Db } from '@/db/types';

import { offSource } from './off';
import { FoodSourceError, type FoodSource, type OnlineFood, type OnlineSourceId, type SourceFailure } from './types';
import { usdaEnabled, usdaSource } from './usda';

export { FoodSourceError, SOURCE_LABEL } from './types';
export type { OnlineFood, OnlineSourceId, SourceFailure } from './types';

export const SOURCES: Record<OnlineSourceId, FoodSource> = { usda: usdaSource, off: offSource };

/** Saves an online food (fetching its servings first when search left them out) and returns its id. */
export async function saveOnlineFood(db: Db, food: OnlineFood): Promise<string> {
  let full = food;
  if (food.needsDetails) {
    try {
      full = await SOURCES[food.source].details?.(food) ?? food;
    } catch {
      full = { ...food, needsDetails: false }; // offline: save it per 100 g, without household servings
    }
  }
  return upsertOnlineFood(db, full);
}

export function failureOf(e: unknown): { kind: SourceFailure; retryInMs?: number } {
  return e instanceof FoodSourceError ? { kind: e.kind, retryInMs: e.retryInMs } : { kind: 'error' };
}

/** "Open Food Facts is busy. Try again in a minute." */
export function failureMessage(label: string, f: { kind: SourceFailure; retryInMs?: number }): string {
  switch (f.kind) {
    case 'offline':
      return `Can't reach ${label}. Check your connection.`;
    case 'timeout':
      return `${label} took too long.`;
    case 'busy':
      return `${label} is busy. Try again in a minute.`;
    case 'limit':
      return f.retryInMs ? `Too many searches. ${label} is available again in ${Math.ceil(f.retryInMs / 1000)} s.` : `${label} is rate limited. Try again in a minute.`;
    default:
      return `${label} didn't answer.`;
  }
}

export { usdaEnabled };
