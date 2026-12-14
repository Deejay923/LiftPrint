import type { Food } from '@/db/foods';
import type { SavedMealItem } from '@/db/savedMeals';

import { nutrientsFor, unitOptions } from './nutrition';

/** A saved-meal item (a snapshot of nutrients) for a food at some amount. */
export function itemFromFood(food: Food, quantity: number, unit: string): SavedMealItem {
  const n = nutrientsFor(food, quantity, unit);
  const opt = unitOptions(food).find((o) => o.key === unit);
  return {
    food_id: food.id,
    name: food.name,
    quantity,
    unit,
    unit_label: unit.startsWith('s:') ? (opt?.label ?? null) : null,
    amount: n.amount,
    kcal: n.kcal,
    protein: n.protein,
    carbs: n.carbs,
    fat: n.fat,
    fiber: n.fiber,
  };
}
