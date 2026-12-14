/**
 * Chains whose menus come from their Nutritionix "Interactive Nutrition Menu" page (nutritionix.com/<slug>/menu/premium),
 * the calculator the chains publish their data through (Taco Bell's own nutrition page links to it). The user chose this
 * source on 2026-12-14 for chains whose own sites block automated fetches; the rest stay on MenuStat 2018.
 *   npx tsx scripts/restaurants/nutritionix.mts [chain-slug ...]     (no args = every chain below)
 * One fetch per chain into the git-ignored cache; names and numbers only. Skipped: limited-time and regional menus,
 * combo meals and kids' meals (log the parts), alcohol, Canada-only items, and most fountain flavours (plan: core
 * drinks only). Prints each chain's "Last Updated" date: put it in chains.json as `retrieved` (the caption shows it).
 */
import type { Category } from '../../src/lib/restaurants/types.ts';
import { macrosAgree } from '../../src/lib/restaurants/validate.ts';

import { cached, cleanName, writeChainCsv, type Item } from './common.mts';

type Cat = Category | ((name: string) => Category | null) | null;
interface Chain {
  nx: string;
  sections: Record<string, Cat>;
  /** Extra per-item filter; false drops the item. */
  keep?: (name: string, section: string) => boolean;
  /** Tidies a name (strip a section prefix the page repeats). */
  rename?: (name: string, section: string) => string;
  /** Sections matched by pattern, tried after the exact and first-words names in `sections`. */
  match?: [RegExp, Cat][];
  /** What one serving is ("1 slice (1/8 pizza)"), when the page says so. */
  serving?: (name: string, section: string) => string | undefined;
}

/** Fountain drinks: only the top sellers, in every size (plan: "fountain drinks S/M/L for the top 3"). */
const TOP_SODA = /coca-cola|^coke\b|diet coke|coke zero|sprite|^pepsi|diet pepsi|dr\.? pepper|mtn dew|mountain dew|baja blast|sweet tea|iced tea/i;
const sandwichOrChicken = (n: string): Category => (/sandwich|mccrispy|mcchicken|filet|fish|burger|wrap|club|slider|melt/i.test(n) ? 'sandwiches' : 'chicken');
const TB_DRINK = /freeze|energy|refresca|drink|\btea\b|coffee|chiller|latte|soda/i;
/** Taco Bell's "New" and "Cantina" sections mix everything; the item's own words decide. */
const tacoBell = (n: string): Category =>
  /burrito|taco|quesadilla|chalupa|gordita|crunchwrap|quesarito|slider|melt|griller|stacker/i.test(n) ? 'tacos-burritos'
    : /bowl/i.test(n) ? 'bowls'
    : TB_DRINK.test(n) ? 'drinks'
    : /packet|sauce/i.test(n) ? 'sauces'
    : /strips|nuggets|wings/i.test(n) ? 'chicken'
    : /empanada|cinna|churro|twists|delights|cookie|brownie/i.test(n) ? 'desserts'
    : /nacho|fries|potato|beans|rice|chips/i.test(n) ? 'sides'
    : 'tacos-burritos';

export const CHAINS: Record<string, Chain> = {
  'taco-bell': {
    nx: 'taco-bell',
    sections: {
      New: tacoBell,
      'Cantina Chicken Menu': tacoBell,
      Tacos: 'tacos-burritos',
      Burritos: 'tacos-burritos',
      Nachos: 'sides',
      Quesadillas: 'tacos-burritos',
      Specialties: 'tacos-burritos',
      'Sides & Sweets': tacoBell,
      Drinks: 'drinks',
      'Live Mas Cafe': 'drinks',
      'Luxe Value Menu': 'tacos-burritos',
      'Breakfast (Regional)': (n) => (/packet|sauce/i.test(n) ? 'sauces' : /cinnabon|delights/i.test(n) ? null : 'breakfast'),
      'Dirty Sodas': null,
      'Fountain Beverages (16 oz)': 'drinks',
      'Fountain Beverages (20 oz)': 'drinks',
      'Fountain Beverages (30 oz)': 'drinks',
    },
    keep: (n, s) => !s.startsWith('Fountain') || TOP_SODA.test(n),
    rename: (n) => n.replace(/\s*\(V\)$/, '').replace(/ - Value Menu$/, ''),
  },
  mcdonalds: {
    nx: 'mcdonalds',
    sections: {
      Breakfast: 'breakfast',
      Burgers: 'burgers',
      'Chicken & Fish Sandwiches': 'sandwiches',
      'McNuggets & McCrispy Strips': 'chicken',
      'Fries & Sides': (n) => (/sauce|\bdip\b|ketchup|dressing|packet|honey/i.test(n) ? 'sauces' : 'sides'),
      'Sweets & Treats': (n) => (/shake/i.test(n) ? 'drinks' : 'desserts'),
      'McCafe Coffees': 'drinks',
      Beverages: 'drinks',
    },
    keep: (n, s) => s !== 'Beverages' || TOP_SODA.test(n) || /milk|juice|water|lemonade|hi-c/i.test(n),
  },
  sonic: {
    nx: 'sonic',
    sections: {
      Burgers: 'burgers',
      'Make It Yours': 'components',
      'Toaster Sandwiches': 'sandwiches',
      Chicken: sandwichOrChicken,
      Sandwiches: 'sandwiches',
      'Hot Dogs': 'sandwiches',
      Breakfast: 'breakfast',
      Coffee: 'drinks',
      'Snacks & Sides': 'sides',
      'Sonic Blast': 'desserts',
      'Hand-Mixed Classic Shakes': 'desserts',
      'Hand-Mixed Master Shakes': 'desserts',
      Sundaes: 'desserts',
      Floats: 'desserts',
      Slushes: 'drinks',
      'All-Natural Lemonade': 'drinks',
      'Soft Drinks': 'drinks',
      Refreshers: 'drinks',
      'Iced Teas': 'drinks',
      Juices: 'drinks',
      'Signature Limeades': 'drinks',
      'Specialty Sodas': 'drinks',
      Water: 'drinks',
      'Condiments & Dipping Sauces': 'sauces',
    },
    keep: (n, s) => s !== 'Soft Drinks' || TOP_SODA.test(n),
  },
  'burger-king': {
    nx: 'burger-king',
    sections: {
      Breakfast: 'breakfast',
      'Flame Grilled Burgers': (n) => (/chicken|fish/i.test(n) ? 'sandwiches' : 'burgers'),
      'Chicken & Fish': sandwichOrChicken,
      Sides: (n) => (/\bsauce\b|dressing/i.test(n) ? 'sauces' : 'sides'),
      'Drinks & Coffee': (n) => (/shake/i.test(n) ? 'desserts' : 'drinks'),
      Sweets: 'desserts',
    },
    keep: (n, s) => s !== 'Drinks & Coffee' || !/fanta|barq|seagram|minute maid|hi-c|powerade|dasani|fuze|mello|pibb/i.test(n),
  },
  starbucks: {
    nx: 'starbucks',
    sections: {
      'Starbucks Refreshers Beverages': 'drinks',
      'Iced Coffee': 'drinks',
      'Iced Tea': 'drinks',
      'Freshly Brewed Coffee': 'drinks',
      'Chocolate Beverages': 'drinks',
      'Espresso Beverages': 'drinks',
      'Frappuccino Blended Beverages': 'drinks',
      'Tea Beverages': 'drinks',
      'Cold Brew Coffee': 'drinks',
      'Other Beverages': 'drinks',
      'Hot Breakfast': 'breakfast',
      Oatmeal: 'breakfast',
      Bakery: 'breakfast',
      Treats: 'desserts',
      Lunch: (n) => (/spread/i.test(n) ? 'components' : 'sandwiches'),
      Snacks: 'sides',
    },
    // Plan: Tall/Grande/Venti of the core drinks with the default milk (2%); no other milks, no Short/Kids/Trenta.
    keep: (n, s) => {
      if (!/Beverage|Coffee|Tea/.test(s) || /Breakfast/.test(s)) return true;
      if (!/, (Tall|Grande|Venti)$/.test(n)) return false;
      return !/nonfat|almond|coconut|soy|\boat|whole milk|breve|half|heavy cream|\blight\b|no whip|sugar-free/i.test(n);
    },
  },
  checkers: {
    nx: 'checkers',
    sections: {
      'Burgers & Sandwiches': (n) => (/chicken|fish/i.test(n) ? 'sandwiches' : 'burgers'),
      'Chicken & Fish': sandwichOrChicken,
      'Local Flavors': (n) => (/nugget|wing|tender/i.test(n) ? 'chicken' : /chicken|fish/i.test(n) ? 'sandwiches' : 'burgers'),
      'Sauces & Dressings': 'sauces',
      'Fries & Sides': (n) => (/^bacon/i.test(n) ? 'components' : 'sides'),
      'Desserts, Shakes & Sweet Sides': 'desserts',
      'Slushies & Chill Stop': 'drinks',
      'Ice Cold Drinks': 'drinks',
    },
    keep: (n, s) => s !== 'Ice Cold Drinks' || TOP_SODA.test(n),
    rename: (n) => n.replace(/Butfalo/g, 'Buffalo'),
  },
  'panda-express': {
    nx: 'panda-express',
    sections: {
      Sides: 'sides',
      Vegetables: 'entrees',
      Specialty: 'entrees',
      Chicken: 'entrees',
      'Chicken Breast': 'entrees',
      Beef: 'entrees',
      Seafood: 'entrees',
      Appetizers: 'sides',
      More: (n) => (/sauce|mustard|soy/i.test(n) ? 'sauces' : /cookie|pie|fortune/i.test(n) ? 'desserts' : 'sides'),
      Soup: 'sides',
      Beverages: 'drinks',
    },
    keep: (n, s) => s !== 'Beverages' || TOP_SODA.test(n) || /lemonade|tea/i.test(n),
  },
  chipotle: {
    nx: 'chipotle',
    sections: {
      Tortilla: 'components',
      'Meat or Tofu': 'components',
      Fillings: 'components',
      Toppings: 'components',
      Extras: (n) => (/chips/i.test(n) ? 'sides' : 'components'),
      Drinks: 'drinks',
    },
    keep: (n, s) => s !== 'Drinks' || TOP_SODA.test(n) || /lemonade|agua|tea/i.test(n),
  },
  qdoba: {
    nx: 'qdoba',
    sections: {
      'Ingredients for Entrees': 'components',
      'Signature Eats': (n) => (/bowl/i.test(n) ? 'bowls' : /salad/i.test(n) ? 'salads' : 'tacos-burritos'),
      'Fountain Beverages': 'drinks',
      'Bottled Beverages': null,
      Dessert: 'desserts',
    },
    keep: (n, s) => s !== 'Fountain Beverages' || TOP_SODA.test(n),
    rename: (n) => n.replace(/\s*\(V\)/g, '').replace(/\s*\(US\)/g, ''),
  },
  subway: {
    nx: 'subway',
    sections: {
      '6" Sandwiches': 'sandwiches',
      'Fresh Fit': 'sandwiches',
      Wraps: 'sandwiches',
      'Protein Pockets': 'sandwiches',
      Salads: 'salads',
      'Protein Bowls': 'bowls',
      Breakfast: 'breakfast',
      '8" Pizza': 'pizza',
      Sliders: 'sandwiches',
      Breads: 'components',
      'Sandwich Condiments & Toppings': 'sauces',
      Vegetables: 'components',
      Cheese: 'components',
      'Individual Proteins': 'components',
      'Cookies & Sides': (n) => (/cookie/i.test(n) ? 'desserts' : 'sides'),
      Soup: 'sides',
    },
    // "Cheesesteaks, 6" Steak Philly" → "6" Steak Philly": in these sections the prefix is the menu group, not the item.
    rename: (n, s) => {
      const t = ['6" Sandwiches', 'Wraps', 'Salads', 'Protein Bowls'].includes(s) ? n.replace(/^[A-Z][A-Za-z' &-]+, (?=\S)/, '') : n;
      return s === 'Fresh Fit' ? `${t} (Fresh Fit)` : t;
    },
  },
  // ---- Chunk 2 ----
  dominos: {
    nx: 'dominos',
    sections: {
      'Specialty Pizzas': 'pizza',
      'Breakfast Pizzas': 'pizza',
      // Per-slice portions of each crust, sauce, cheese and topping, for a pizza built from scratch.
      'Build Your Own Pizza': 'components',
      'Build Your Own Hoagie': null,
      Breads: 'sides',
      Chicken: 'chicken',
      Desserts: 'desserts',
      'Dipping Cups': 'sauces',
      'Loaded Tots': 'sides',
      'Oven-Baked Sandwiches': 'sandwiches',
      'Penne Pasta': 'entrees',
      'Salads & Salad Dressing': (n) => (/dressing/i.test(n) ? 'sauces' : 'salads'),
      Hoagies: 'sandwiches',
    },
    // Domino's publishes its pizzas per slice (340 kcal for a large specialty pizza is one slice, not the pie).
    serving: (_n, s) => (/Pizzas$/.test(s) ? '1 slice' : undefined),
  },
  'pizza-hut': {
    nx: 'pizza-hut',
    sections: {
      'Deep Dish Pizza': 'pizza',
      'Pizza Hut Melts': 'sandwiches',
      Pasta: 'entrees',
      "P'Zone": 'pizza',
      Salad: 'salads',
      'Salad Dressing': 'sauces',
      Sandwich: 'sandwiches',
      'Sandwich Sides': 'sides',
      Wings: 'chicken',
      Sides: 'sides',
      'Dipping Sauce': 'sauces',
      Drinks: 'drinks',
      Dessert: 'desserts',
    },
    match: [
      // Regional, buffet, Express (airports, Target) and limited-time pizzas are not the core menu.
      [/^(Regional|Buffet|Express|Small Express)\b|Limited Time/, null],
      [/^(Personal Pan|Small|Medium|Large) .*Slices\b/, 'pizza'],
      // Wing sauces are listed once per wing type: name says which.
      [/^Wing Sauces/, 'sauces'],
      // Per-slice cheese, crust, sauce and topping portions: the whole slices above already cover them.
      [/^(Cheese|Crust|Drizzles|Sauce|Toppings|Beer|Buffet Pasta)\b/, null],
    ],
    keep: (n, s) => s !== 'Drinks' || /^(16|22|32) oz Fountain - (Coca-Cola|Pepsi|Diet Pepsi|Dr\. Pepper|MTN Dew|Sprite|Brisk|Tropicana Lemonade)/.test(n),
    rename: (n, s) => (s.startsWith('Wing Sauces - Traditional') ? `${n} (6 wings)` : s.startsWith('Wing Sauces - Boneless') ? `${n} (8 boneless)` : n),
    serving: (_n, s) => {
      const m = s.match(/1 slice = (1\/\d+)/);
      return m ? `1 slice (${m[1]} pizza)` : undefined;
    },
  },
  'panera-bread': {
    nx: 'panera-bread',
    sections: {
      'Bagels & Spreads': (n) => (/cream cheese|spread|butter/i.test(n) ? 'components' : 'breakfast'),
      Breads: 'sides',
      Breakfast: 'breakfast',
      'Dressings, Sauces & Spreads': 'sauces',
      Drinks: 'drinks',
      'Pastries & Sweets': 'desserts',
      'Salads & Stuffers': 'salads',
      Sandwiches: 'sandwiches',
      Sides: 'sides',
      'Soups & Mac': 'entrees',
      Catering: null,
      'Grab N Go': 'sandwiches',
      Kids: null,
      'Market Bowls': 'bowls',
    },
    // Drinks: the cafe sizes only, no drive-thru duplicates, group jugs, bottles, cans, syrup pumps or other sodas.
    keep: (n, s) =>
      s !== 'Drinks' ||
      (!/drive.?thru|group|serves \d|pump|packet|bottle|\bcan\b|half & half|dasani|fanta|ginger ale|root beer|pibb|starry|powerade|sobe|caffeine free|wild cherry|fruit punch/i.test(n) &&
        !/^(add|substitute)\b|^sugar$/i.test(n)),
  },
  honeygrow: {
    nx: 'honeygrow',
    sections: {
      'Suggested Stir-Fry': 'bowls',
      'Suggested Salad': 'salads',
      'Suggested Honeybar': 'desserts',
    },
    match: [
      [/CYO\) (Stir-Fry - Sauce|Salad - Dressings)/, 'sauces'],
      [/CYO\) Honeybar - Sides/, (n) => (/brownie/i.test(n) ? 'desserts' : 'sides')],
      [/^Create Your Own/, 'components'],
    ],
    rename: (n, s) => {
      const t = n.replace(/\s*\(GF\)$/, '');
      const kind = s === 'Suggested Stir-Fry' ? 'Stir-Fry' : s === 'Suggested Salad' ? 'Salad' : s === 'Suggested Honeybar' ? 'Honeybar' : '';
      return kind && !t.toLowerCase().includes(kind.toLowerCase()) ? `${t} ${kind}` : t;
    },
  },
  'bubbakoos-burritos': {
    nx: 'bubbakoos-burritos',
    sections: {
      'Signature Creations': tacoBell,
      Burritos: (n) => (/breakfast/i.test(n) ? 'breakfast' : 'tacos-burritos'),
      'Fusion Fit Bowls': (n) => (/cup of protein/i.test(n) ? 'components' : 'bowls'),
      'Quesadillas & Chiwawas': 'tacos-burritos',
      Tacos: 'tacos-burritos',
      Nachos: 'entrees',
      'Taco Salads': 'salads',
      'Veggie Lovers': (n) => (/bowl/i.test(n) ? 'bowls' : /bites/i.test(n) ? 'sides' : 'tacos-burritos'),
      'Value Deals': null,
      'Curly Fries & Tater Tots': 'sides',
      'Chips, Dips & Sides': 'sides',
      'Kids Menu': null,
      Sweets: 'desserts',
    },
  },
  // ---- Chunk 3 (sit-down): alcohol, kids, catering/platters, airport and arena menus are left out ----
  chilis: {
    nx: 'chilis',
    sections: {
      Appetizers: (n) => (/wings/i.test(n) ? 'chicken' : 'sides'),
      Fajitas: 'entrees',
      'Big Mouth Burgers': 'burgers',
      'Crispy Chicken Sandwiches': 'sandwiches',
      'Extras and Add-Ons': 'components',
      'Chicken Crisper Combos': 'chicken',
      'Dipping Sauces': 'sauces',
      'BBQ Classics': (n) => (/quesadilla/i.test(n) ? 'tacos-burritos' : /crispers/i.test(n) ? 'chicken' : 'entrees'),
      Steaks: 'entrees',
      Pastas: 'entrees',
      'Guiltless Grill': 'entrees',
      Quesadillas: 'tacos-burritos',
      '3 for Me': 'entrees',
      'Salads, Soups, and Bowls': (n) => (/\d(\.\d)? oz$/.test(n) ? 'sauces' : /bowl|cup/i.test(n) ? 'sides' : 'salads'),
      Alcohol: null,
      Desserts: 'desserts',
      Sides: 'sides',
      'Kids Menu': null,
      Beverages: 'drinks',
      'Party Platters': null,
    },
    rename: (n) => n.replace(/^Quesadillas - (.*)$/, '$1 Quesadilla').replace(/^Spirte\b/, 'Sprite').replace(/Pototatoes/, 'Potatoes'),
  },
  'tgi-fridays': {
    nx: 'tgi-fridays',
    sections: {
      'Handcrafted Cocktails': null,
      Margaritas: null,
      'Draft Beers': null,
      'Beer Bottles & Cans': null,
      'Seltzers & Cider': null,
      Wines: null,
      'Non-Alcoholic Drinks': 'drinks',
      'Meal Deals': null,
      'Appetizers & Small Plates': (n) => (/dressing|aioli$/i.test(n) && !/fries|bites/i.test(n) ? 'sauces' : 'sides'),
      Wings: 'chicken',
      'Krispy Rice': 'entrees',
      'From The Grill': 'entrees',
      'Add-On Extra Meat': 'components',
      Sides: 'sides',
      'Premium Sides': 'sides',
      'Fridays Feast': 'entrees',
      'Burgers & Sandwiches': (n) => (/burger|cheeseburger/i.test(n) ? 'burgers' : /sandwich|melt|club|wrap/i.test(n) ? 'sandwiches' : 'components'),
      Entrees: 'entrees',
      'Salads, Soups & Bowl': (n) => (/dressing|vinaigrette/i.test(n) ? 'sauces' : /bowl/i.test(n) ? 'bowls' : /soup/i.test(n) ? 'sides' : 'salads'),
      Desserts: 'desserts',
      "Kid's Menu": null,
    },
    rename: (n) => n.replace(/^Appetizers, /, ''),
  },
  'outback-steakhouse': {
    nx: 'outback-steakhouse',
    sections: {
      'Aussie-Tizers': 'sides',
      'Soups & Side Salads': (n) => (/dressing|vinaigrette/i.test(n) ? 'sauces' : /soup|chili/i.test(n) ? 'sides' : 'salads'),
      'Big Bowl Salads': 'salads',
      'So Many Ways to Steak': 'entrees',
      'Plus It Up': 'components',
      'From the Sea': 'entrees',
      "Steak 'N Mate Combos": 'entrees',
      'Steakhouse Potatoes & Sides': 'sides',
      'More Down Under Faves': 'entrees',
      'Sammies & Burgers': (n) => (/^add/i.test(n) ? 'components' : /burger/i.test(n) ? 'burgers' : 'sandwiches'),
      'Sweet Finish': 'desserts',
      "What's For Lunch?": 'entrees',
      'Joey Menu': null,
      Catering: null,
      Airport: null,
      'Outback Steakhouse at Amalie Arena': null,
      'Soft Drinks & Spirit Free Beverages': 'drinks',
      Waters: null,
      Beer: null,
      Wine: null,
      'Margaritas & Mojitos': null,
      Cocktails: null,
    },
    keep: (n) => !/\(regional\)/i.test(n),
    rename: (n) => n.replace(/Coke-a-Cola/g, 'Coca-Cola'),
  },
  'texas-roadhouse': {
    nx: 'texas-roadhouse',
    sections: {
      'Just for Starters': 'sides',
      'Just for Starters - Dipping Sauces (2 oz)': 'sauces',
      'Just for Starters - Sauces (3 oz) & Toppings (6 oz)': 'sauces',
      'Just for Starters - Combo Appetizer Options': 'sides',
      'Just for Starters - Combo Appetizer Sauces (3 oz)': 'sauces',
      Salads: 'salads',
      'Salads - Made-from-Scratch Dressings (3 oz)': 'sauces',
      'Salads - Add Toppings': 'components',
      'Hand-Cut Steaks': 'entrees',
      'Hand-Cut Steaks - Filet Medallions Sauces (4 oz)': 'sauces',
      'Hand-Cut Steaks - Prime Rib Options (2 oz)': 'sauces',
      'Fall-off-the-Bone Ribs': 'entrees',
      'Texas Size Combos': 'entrees',
      'Chicken Specialties': 'entrees',
      'Chicken Specialties - Dipping Sauces (2 oz)': 'sauces',
      'Country Dinners': 'entrees',
      'Country Fried Chicken & Sirloin - Gravy Options (6 oz)': 'sauces',
      'Dockside Favorites': 'entrees',
      'Dockside Favorites - Creole Mustard Sauce (3 oz) & Tartar Sauce (2 oz)': 'sauces',
      'Kids Beverages': null,
      'Burgers & Sandwiches': (n) => (/burger/i.test(n) ? 'burgers' : 'sandwiches'),
      'Burgers - Add Bacon': 'components',
      'Legendary Sides & Extras': 'sides',
      'Legendary Sides - House Salad Made-from-Scratch Dressings (2 oz)': 'sauces',
      Sidekicks: 'sides',
      Desserts: 'desserts',
      'Soft Drinks': 'drinks',
      'Flavored Lemonades': 'drinks',
      'Iced Tea': 'drinks',
      'Other Beverages': (n) => (/water/i.test(n) ? null : 'drinks'),
      Margaritas: null,
      'Margarita Kickers': null,
      'Signature Cocktails': null,
      'Signature Cocktails - Kicker': null,
      Wine: null,
    },
    match: [
      [/^Kids & Ranger/, null],
      [/^Smother Options|^Legendary Sides - .*Toppings|^Soups & Chilis - Add Saltine/, 'components'],
    ],
    // Sub-sections repeat names (Ranch Dressing, Bacon, Cheddar Cheese) in different portions: the name says which.
    rename: (n, s) => {
      const t = n.replace(/\s*\(in selected stores only\)/i, '');
      const oz = s.match(/^[^(]* - [^(]*\((\d+) oz\)$/);
      if (oz) return `${t} (${oz[1]} oz)`;
      if (s.startsWith('Just for Starters - Sauces')) return `${t} (appetizer)`;
      if (s.startsWith('Just for Starters - Combo')) return `${t} (combo appetizer)`;
      if (s.startsWith('Dockside Favorites - ')) return t;
      if (s === 'Salads - Add Toppings') return `${t} (salad topping)`;
      const top = s.match(/^Legendary Sides - (.*) Toppings/);
      if (top) return `${t} (${top[1].toLowerCase()} topping)`;
      if (s.startsWith('Smother Options for Steaks Less')) return `${t} (smother, steak under 11 oz)`;
      if (s.startsWith('Smother Options for Steaks 11')) return `${t} (smother, steak 11 oz+)`;
      if (s.startsWith('Smother Options for Double')) return `${t} (smother, double pork chop)`;
      if (s.startsWith('Smother Options for Country')) return `${t} (smother, country fried)`;
      if (s.startsWith('Smother Options for Chicken')) return `${t} (smother, chicken or pork chop)`;
      return t;
    },
  },
  'longhorn-steakhouse': {
    nx: 'longhorn-steakhouse',
    sections: {
      Mules: null,
      'Hand-Crafted Margaritas': null,
      'Signature Bourbon Cocktails': null,
      Beer: null,
      Wine: null,
      'Bottomless Beverages': (n) => (/water/i.test(n) ? null : 'drinks'),
      'Epic Beginnings': (n) => (/\(add-on for /.test(n) ? 'components' : 'sides'),
      'Soups & Salads': (n) => (/soup|chili/i.test(n) ? 'sides' : 'salads'),
      'Dressings & Dipping Sauces': 'sauces',
      "Children's Menu": null,
    },
    match: [
      [/^(Lunch|Dinner) Entrees - Great Steak Additions/, 'components'],
      [/^(Lunch|Dinner) Entrees/, (n) => (/\(add-on for /.test(n) ? 'components' : /sandwich/i.test(n) ? 'sandwiches' : /burger/i.test(n) ? 'burgers' : /salad/i.test(n) ? 'salads' : 'entrees')],
      [/^Steakhouse Sides/, 'sides'],
      [/^Desserts/, 'desserts'],
    ],
    // "Chicken Fried Chicken, Add Gravy" is the gravy alone: say so, so it isn't logged as the dish.
    rename: (n) => {
      const lunch = /^Lunch, /.test(n);
      const t = n.replace(/^Lunch, /, '').replace(/\s*\(Lunch\)$/, '');
      const add = t.match(/^(.*), Add (.*)$/);
      const u = add ? `${add[2]} (add-on for ${add[1]})` : t;
      return lunch || /\(Lunch\)$/.test(n) ? `${u} (Lunch)` : u;
    },
  },
};

/** Never in a chain's list: meals and kids' meals (log the parts), alcohol, Canada-only, limited-time. */
const SKIP = /\bmeal\b|happy meal|\bkids?\b|canada|limited time|\(lto\)/i;

const decode = (s: string): string =>
  cleanName(s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;/g, "'"));

export interface Parsed { updated: string; sections: { name: string; rows: { name: string; v: Record<string, number | null> }[] }[] }

/** The page's table: section rows, then item rows whose cells are keyed by the header text (Calories, Protein (g)...). */
export function parsePage(html: string): Parsed {
  const updated = html.match(/Last Updated:<\/strong>\s*(\d{2})\/(\d{2})\/(\d{4})/);
  if (!updated) throw new Error('no "Last Updated" date on the page');
  const head = new Map<string, string>();
  for (const th of html.matchAll(/<th[^>]*id="(inmGrid_c\d+)"[^>]*>([\s\S]*?)<\/th>/g)) {
    const label = th[2].match(/<span aria-hidden="true">([^<]*)<\/span>/);
    if (label) head.set(th[1], label[1].trim());
  }
  for (const need of ['Calories', 'Total Fat (g)', 'Total Carbohydrates (g)', 'Protein (g)']) {
    if (![...head.values()].includes(need)) throw new Error(`column "${need}" is not in the table any more`);
  }
  const out: Parsed = { updated: `${updated[3]}-${updated[1]}-${updated[2]}`, sections: [] };
  for (const part of html.split(/<tr[^>]*class="subCategory"[^>]*>/).slice(1)) {
    const name = decode(part.split('</tr>')[0].replace(/<[^>]*>/g, ' '));
    const sec = { name, rows: [] as Parsed['sections'][number]['rows'] };
    for (const row of part.matchAll(/<tr class="(?:odd|even)">([\s\S]*?)<\/tr>/g)) {
      const title = row[1].match(/class="nmItem" title="([^"]*)"/);
      if (!title) continue;
      const v: Record<string, number | null> = {};
      for (const cell of row[1].matchAll(/<td class="col"[^>]*headers="(inmGrid_c\d+)"[^>]*>([\s\S]*?)<\/td>/g)) {
        const text = cell[2].replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/,/g, '').trim();
        // "<1 g" is published as an upper bound; 0 keeps the row honest without inventing a figure.
        const n = text.startsWith('<') ? 0 : Number(text);
        v[head.get(cell[1]) ?? cell[1]] = text === '' || !Number.isFinite(n) ? null : n;
      }
      sec.rows.push({ name: decode(title[1]), v });
    }
    out.sections.push(sec);
  }
  return out;
}

/** Section names are matched on their first words: some carry a sentence after them ("Cantina Menu At participating..."). */
const sectionCat = (chain: Chain, section: string): Cat | undefined => {
  if (section in chain.sections) return chain.sections[section];
  const key = Object.keys(chain.sections).find((k) => section.startsWith(`${k} `));
  if (key !== undefined) return chain.sections[key];
  return chain.match?.find(([re]) => re.test(section))?.[1];
};

export function toItems(chain: Chain, page: Parsed, log: (s: string) => void = console.warn): Item[] {
  const items: Item[] = [];
  const seen = new Set<string>();
  for (const sec of page.sections) {
    const cat = sectionCat(chain, sec.name);
    if (cat === undefined) { log(`  section skipped: ${sec.name} (${sec.rows.length})`); continue; }
    if (cat === null) continue;
    for (const r of sec.rows) {
      if (SKIP.test(r.name) || (chain.keep && !chain.keep(r.name, sec.name))) continue;
      const name = chain.rename ? chain.rename(r.name, sec.name) : r.name;
      const category = typeof cat === 'function' ? cat(name) : cat;
      if (!category) continue;
      const kcal = r.v['Calories'], fat = r.v['Total Fat (g)'], carbs = r.v['Total Carbohydrates (g)'], protein = r.v['Protein (g)'];
      if (kcal == null || fat == null || carbs == null || protein == null) { log(`  missing numbers: ${name}`); continue; }
      // The source contradicts itself (kcal vs 4/4/9): drop the row rather than guess which number is wrong.
      if (!macrosAgree(kcal, protein, carbs, fat)) { log(`  dropped, kcal disagrees with macros: ${name}`); continue; }
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const serving = chain.serving?.(name, sec.name);
      items.push({ item: name, category, ...(serving ? { serving } : {}), kcal, protein, carbs, fat, fiber: r.v['Dietary Fiber (g)'] ?? null });
    }
  }
  return items;
}

if (process.argv[1]?.endsWith('nutritionix.mts')) {
  const wanted = process.argv.slice(2);
  for (const [slug, chain] of Object.entries(CHAINS)) {
    if (wanted.length && !wanted.includes(slug)) continue;
    const page = parsePage(await cached(slug, 'nutritionix.html', `https://www.nutritionix.com/${chain.nx}/menu/premium`));
    console.log(`${slug}: Nutritionix last updated ${page.updated}`);
    writeChainCsv(slug, toItems(chain, page));
  }
}
