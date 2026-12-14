import type { FoodInput } from '@/db/foods';
import type { FoodServing } from '@/lib/nutrition';

export type OnlineSourceId = 'off' | 'usda';

/** A food from an online source, ready to save as a `foods` row (source + source_id + barcode). */
export interface OnlineFood extends Omit<FoodInput, 'servings' | 'barcode'> {
  servings: FoodServing[];
  source: OnlineSourceId;
  source_id: string;
  barcode: string | null;
  /** True when the label's calories and macros disagree (see foodQuality). A note, never a block. */
  suspect: boolean;
  /** Other sources that listed the same barcode (set by merge). */
  alsoOn?: OnlineSourceId[];
  /** Servings are only fetched when you open the food (USDA generic foods). */
  needsDetails?: boolean;
}

export type SourceFailure = 'offline' | 'timeout' | 'busy' | 'limit' | 'error';

export class FoodSourceError extends Error {
  constructor(public kind: SourceFailure, message: string, public retryInMs?: number) {
    super(message);
  }
}

/**
 * What the add and scan screens know about a source. Replacing OFF + USDA with your own server
 * later means one new implementation of this, and no screen changes.
 */
export interface FoodSource {
  id: OnlineSourceId;
  label: string;
  search(query: string, signal?: AbortSignal): Promise<OnlineFood[]>;
  lookupBarcode(code: string, signal?: AbortSignal): Promise<OnlineFood | null>;
  /** Fills in servings (and anything else search results leave out). */
  details?(food: OnlineFood, signal?: AbortSignal): Promise<OnlineFood>;
}

export const SOURCE_LABEL: Record<OnlineSourceId | 'custom', string> = {
  off: 'Open Food Facts',
  usda: 'USDA',
  custom: 'Yours',
};
