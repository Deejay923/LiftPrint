/** Restaurant foods: what the data files and the bundled table hold. */

export const CATEGORIES = [
  'burgers', 'sandwiches', 'chicken', 'tacos-burritos', 'bowls', 'pizza', 'entrees', 'salads', 'breakfast',
  'sides', 'desserts', 'drinks', 'sauces', 'components',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Shown first in a chain's menu and in search ("entrées before sides, sides before sauces"). */
export const CATEGORY_TIER: Record<Category, 0 | 1 | 2> = {
  burgers: 0, sandwiches: 0, chicken: 0, 'tacos-burritos': 0, bowls: 0, pizza: 0, entrees: 0, salads: 0, breakfast: 0,
  sides: 1, desserts: 1, drinks: 1,
  sauces: 2, components: 2,
};

export const isCategory = (s: string): s is Category => (CATEGORIES as readonly string[]).includes(s);

export type ChainStatus = 'official' | 'menustat-only' | 'unavailable';
export type ChainMethod = 'json' | 'pdf' | 'html' | 'manual';

export interface ChainEntry {
  slug: string;
  name: string;
  aliases: string[];
  /** The chain's name in the MenuStat CSV, or null when MenuStat doesn't cover it. */
  menustat: string | null;
  status: ChainStatus;
  source_url?: string;
  /** ISO date the official data was collected. */
  retrieved?: string;
  method?: ChainMethod;
  /** Five item names checked against the official site. */
  spot_checked?: string[];
  notes?: string;
}

/** One menu item, ready for the bundled table. Nutrients are per the serving as published. */
export interface RestaurantRow {
  chain: string;
  /** Unique within the chain: an item slug (official) or `ms-<Menu_Item_ID>` (MenuStat). */
  id: string;
  name: string;
  category: Category;
  /** What one serving is ("1 sandwich"), or '' when the source doesn't say. */
  serving: string;
  /** Weight or volume of the serving, when known. */
  amount: number | null;
  unit: 'g' | 'ml' | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  origin: 'official' | 'menustat';
}

export const OFFICIAL_COLUMNS = ['item', 'category', 'serving', 'serving_g', 'kcal', 'protein', 'carbs', 'fat', 'fiber'] as const;
