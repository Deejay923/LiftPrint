import type { EntrySnapshot } from '@/db/diary';
import type { Food } from '@/db/foods';

import { nutrientsFor, servingLabel } from './nutrition';

/** A snapshot (diary entry or saved-meal item) of `quantity` `unit` of a food. Throws for a unit the food doesn't offer. */
export function snapshotOf(food: Food, quantity: number, unit: string): EntrySnapshot {
  const { amount, ...n } = nutrientsFor(food, quantity, unit);
  return { food_id: food.id, name: food.name, quantity, unit, unit_label: servingLabel(food, unit), amount, ...n };
}
