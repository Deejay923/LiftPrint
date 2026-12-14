import type { FoodInput } from '@/db/foods';
import type { FoodServing } from '@/lib/nutrition';

/** Sources asked over the network. */
export type LiveSourceId = 'off' | 'usda';
/** Where a food came from: the live sources, plus the offline restaurant menus in the bundle. */
export type OnlineSourceId = LiveSourceId | 'restaurant';

/** A food from an online source, ready to save as a `foods` row (source + source_id + barcode). */
export interface OnlineFood extends Omit<FoodInput, 'servings' | 'barcode'> {
  servings: FoodServing[];
  source: OnlineSourceId;
  source_id: string;
  barcode: string | null;
  /** True when the label's calories and macros disagree (see foodQuality). A note, never a block. */
  suspect: boolean;
  /** Other sources that listed the same barcode (set by merge). */
  alsoOn?: LiveSourceId[];
  /** Servings are only fetched when you open the food (USDA generic foods). */
  needsDetails?: boolean;
}

export type SourceFailure = 'offline' | 'timeout' | 'busy' | 'limit' | 'error';

/** Why a source failed, and when it can be asked again (rate limits only). */
export interface FailureInfo {
  kind: SourceFailure;
  retryInMs?: number;
}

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
  id: LiveSourceId;
  search(query: string, signal?: AbortSignal): Promise<OnlineFood[]>;
  lookupBarcode(code: string, signal?: AbortSignal): Promise<OnlineFood | null>;
  /** Fills in servings (and anything else search results leave out). */
  details?(food: OnlineFood, signal?: AbortSignal): Promise<OnlineFood>;
}

export const SOURCE_LABEL: Record<OnlineSourceId | 'custom', string> = {
  off: 'Open Food Facts',
  usda: 'USDA',
  restaurant: 'Restaurant',
  custom: 'Yours',
};

/** "usda:12345": identifies an online food across searches and the local `foods` table. */
export const onlineKey = (f: { source: string; source_id: string | null }) => `${f.source}:${f.source_id}`;

/** Label for a `foods.source` value, which is a plain string in the database. */
export const sourceLabel = (source: string): string => SOURCE_LABEL[source as keyof typeof SOURCE_LABEL] ?? source;
