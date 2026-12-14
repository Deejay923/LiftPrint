import type { SavedMealItem } from '@/db/savedMeals';

/**
 * Hands a food chosen for a saved meal (food/add?for=savedMeal → food/detail?for=savedMeal) back to
 * the saved-meal editor. The detail screen calls add(); the editor calls take() when it regains
 * focus. take() empties it, so each pick is used once.
 */
let pending: SavedMealItem[] = [];

export const foodPickResult = {
  add(item: SavedMealItem) {
    pending.push(item);
  },
  take(): SavedMealItem[] {
    const out = pending;
    pending = [];
    return out;
  },
};
