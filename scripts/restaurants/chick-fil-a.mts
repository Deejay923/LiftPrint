/**
 * Chick-fil-A: the nutrition table its own page embeds as JSON (WordPress interactivity state,
 * "nutrition-allergens-table-store"). Official source only; names and numbers only.
 *   npx tsx scripts/restaurants/chick-fil-a.mts
 * Skipped: catering, trays and kids' meals (combos: log the parts). Sizes become one row each.
 */
import type { Category } from '../../src/lib/restaurants/types.ts';

import { cached, cleanName, writeChainCsv, type Item } from './common.mts';

const URL_ = 'https://www.chick-fil-a.com/nutrition-allergens';
const MENU: Record<string, Category | ((name: string) => Category) | null> = {
  Breakfast: 'breakfast',
  'Entrées': (n) => (/sandwich|club|wrap|sub\b/i.test(n) ? 'sandwiches' : 'chicken'),
  Salads: 'salads',
  Sides: 'sides',
  Treats: 'desserts',
  Drinks: 'drinks',
  Coffee: 'drinks',
  'Dipping Sauces': 'sauces',
  Dressings: 'sauces',
  Buns: 'components',
  Proteins: 'components',
  'Salad Toppings': 'components',
  'Sandwich Toppings': 'components',
  'Soup Toppings': 'components',
};

interface Field { label: string; value: string | number }
interface Entry { title: string; sub_items: Entry[]; fields?: Field[] }

const html = await cached('chick-fil-a', 'nutrition.html', URL_);
const m = html.match(/<script id="wp-script-module-data-@wordpress\/interactivity" type="application\/json">\s*([\s\S]*?)<\/script>/);
if (!m) throw new Error('Chick-fil-A: the nutrition data block is not in the page any more');
const state = (JSON.parse(m[1]) as { state: Record<string, { activeTableData: { menu: string; items: Entry[] }[] }> }).state;
const menus = state['nutrition-allergens-table-store'].activeTableData;

const num = (e: Entry, label: string): number | null => {
  const v = e.fields?.find((f) => f.label === label)?.value;
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9.]/g, ''));
  return v == null || v === '' || !Number.isFinite(n) ? null : n;
};

const SIZE_SERIES = /^(small|medium|large|\d+\s*ct)\b/i;
const items: Item[] = [];
const seen = new Set<string>();
for (const menu of menus) {
  const cat = MENU[menu.menu];
  if (!cat) continue;
  for (const top of menu.items) {
    const subs = top.sub_items ?? [];
    // A size series (Small/Medium/Large, 8 ct/12 ct) replaces its parent, which is just one of the sizes.
    const entries = subs.length > 0 && subs.every((s) => SIZE_SERIES.test(cleanName(s.title))) ? subs : [top, ...subs];
    for (const e of entries) {
      const name = cleanName(e.title);
      const kcal = num(e, 'Calories');
      const protein = num(e, 'Protein (g)');
      const carbs = num(e, 'Carbohydrates (g)');
      const fat = num(e, 'Fat (g)');
      if (!name || kcal == null || protein == null || carbs == null || fat == null) {
        console.warn(`skipped (missing numbers): ${menu.menu} / ${name}`);
        continue;
      }
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const grams = num(e, 'Serving Size');
      items.push({
        item: name,
        category: typeof cat === 'function' ? cat(name) : cat,
        serving_g: grams != null && grams > 0 ? grams : null,
        kcal, protein, carbs, fat,
        fiber: num(e, 'Fiber (g)'),
      });
    }
  }
}
writeChainCsv('chick-fil-a', items);
