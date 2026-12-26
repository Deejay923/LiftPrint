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
  // ───── Chunk 4 (common fast food) ─────
  wendys: {
    nx: 'wendys',
    sections: {
      Hamburgers: 'burgers',
      'Chicken, Nuggets & More': (n) => (/sandwich/i.test(n) ? 'sandwiches' : 'chicken'),
      'Fresh-Made Salads': 'salads',
      'Fries & Sides': (n) => (/chili|baked potato|fries|potato|wedges/i.test(n) ? 'sides' : /sauce|dressing/i.test(n) ? 'sauces' : 'sides'),
      Beverages: 'drinks',
      Frosty: 'desserts',
      Bakery: 'desserts',
      "Wendy's Kids' Meal": null,
      'Everyday Value': (n) => (/burger|stack|jbc|junior/i.test(n) ? 'burgers' : /chicken|nugget/i.test(n) ? 'chicken' : /frosty/i.test(n) ? 'desserts' : 'sides'),
      'Breakfast Classics': 'breakfast',
      'Breakfast Burrito': 'breakfast',
      'Breakfast Sides & Sweets': 'breakfast',
      'Breakfast Beverages': 'drinks',
      'Breakfast Croissants': 'breakfast',
      'Breakfast Biscuits': 'breakfast',
    },
    keep: (n, s) => (!s.includes('Beverages') || TOP_SODA.test(n) || /coffee|lemonade|milk|water|juice|tea/i.test(n)) && !/\bbiggie bag\b/i.test(n),
  },
  dunkin: {
    nx: 'dunkin',
    sections: {
      'Limited Time Products': null,
      'Avocado Toast': 'breakfast',
      Bagels: 'breakfast',
      'Coffee Chiller': 'drinks',
      'Cold Brew Coffee': 'drinks',
      Condiments: 'sauces',
      Coolatta: 'drinks',
      'Cream Cheese Spread': 'components',
      Donuts: 'desserts',
      'Donuts - Regional': null,
      "Dunkin' Lemonade Refreshers": 'drinks',
      "Dunkin' Refreshers": 'drinks',
      'Frozen Chocolate': 'drinks',
      'Frozen Specialty': 'drinks',
      'Hash Browns': 'breakfast',
      'Hot Americano': 'drinks',
      'Hot Cappuccino': 'drinks',
      'Hot Chocolate': 'drinks',
      'Hot Coffee': 'drinks',
      'Hot Espresso': 'drinks',
      'Hot Latte': 'drinks',
      'Hot Macchiato': 'drinks',
      'Iced Americano': 'drinks',
      'Iced Cappuccino': 'drinks',
      'Iced Coffee': 'drinks',
      'Iced Espresso': 'drinks',
      'Iced Latte': 'drinks',
      'Iced Macchiato': 'drinks',
      'Iced Tea': 'drinks',
      'Kolache - Regional': null,
      'Kosher Sandwiches and Wraps': null,
      'Kosher Sandwiches and Wraps - Regional': null,
      Lemonade: 'drinks',
      Muffins: 'desserts',
      Munchkins: 'desserts',
      'Other Bakery': 'desserts',
      'Other Bakery - Regional': null,
      Sandwiches: 'breakfast',
      'Sandwiches - Regional': null,
    },
    // Keep default whole-milk / black / cream variants; skip non-dairy duplicate grids and Box 'O Joe.
    keep: (n, s) => {
      if (/box 'o joe/i.test(n)) return false;
      if (/with (skim milk|oatmilk|almondmilk|coconutmilk|2% milk)/i.test(n)) return false;
      if (/^(almondmilk|oatmilk|skim)\b/i.test(n)) return false;
      // Drop "with cream/sugar" variants unless the name starts with Coffee/Original.
      if (s === 'Hot Coffee' || s === 'Iced Coffee') return !/with (cream|sugar)/i.test(n) || /^coffee|^original/i.test(n);
      return true;
    },
  },
  popeyes: {
    nx: 'popeyes',
    sections: {
      'Signature Chicken': 'chicken',
      Tenders: 'chicken',
      Wings: 'chicken',
      Seafood: 'entrees',
      Sandwiches: 'sandwiches',
      Wraps: 'sandwiches',
      'Signature Sides': 'sides',
      'Signature Dipping Sauces': 'sauces',
      Breakfast: 'breakfast',
      Beverages: 'drinks',
      Desserts: 'desserts',
      'Kids Meals': null,
    },
    keep: (n, s) => s !== 'Beverages' || TOP_SODA.test(n) || /lemonade|tea|juice|milk/i.test(n),
  },
  kfc: {
    nx: 'kfc',
    sections: {
      'Limited Time Offers': null,
      'Original Recipe Chicken': 'chicken',
      'Extra Crispy Chicken': 'chicken',
      'Kentucky Grilled Chicken': 'chicken',
      'Spicy Crispy Chicken': 'chicken',
      'Original Recipe Tenders': 'chicken',
      'Kentucky Fried Nuggets': 'chicken',
      'Homestyle Sides (Individual)': 'sides',
      'Homestyle Sides (Family)': null,
      Sandwiches: 'sandwiches',
      'Pot Pie and Bowls': 'bowls',
      'Salads (Does not include dressing or croutons)': 'salads',
      'Dressing and Croutons': 'sauces',
      Desserts: 'desserts',
      'Dipping Sauces & Condiments': 'sauces',
      'Kids Meal': null,
      'Kids Drinks': null,
      'Kids Meal Applesauce': null,
      Beverages: 'drinks',
      'Regional Menu Items': null,
    },
    keep: (n, s) => s !== 'Beverages' || (!/gallon/i.test(n) && (TOP_SODA.test(n) || /lemonade|sweet tea/i.test(n))),
  },
  arbys: {
    nx: 'arbys',
    sections: {
      'Limited Time Offers': null,
      'Slow Roasted Beef': 'sandwiches',
      "Arby's Cheesesteaks": 'sandwiches',
      'Crispy Chicken': (n) => (/slider|sandwich|wrap/i.test(n) ? 'sandwiches' : 'chicken'),
      'Crafted Sandwiches': 'sandwiches',
      'Signature Sides': (n) => (/sauce|cup|dip|au jus|horsey/i.test(n) ? 'sauces' : 'sides'),
      Shakes: 'desserts',
      'Value Menu': (n) => (/turnover|cookie/i.test(n) ? 'desserts' : /slider|roast beef/i.test(n) ? 'sandwiches' : 'sides'),
      'Kids Menu': null,
      Beverages: 'drinks',
      Breakfast: 'breakfast',
      Toppings: 'components',
      'Optional & Regional': null,
    },
    keep: (n, s) => s !== 'Beverages' || TOP_SODA.test(n) || /lemonade|coffee|tea|milk/i.test(n),
    rename: (n) => n.replace(/^Value Menu, /, '').replace(/^(Small|Medium|Large|XL) Drinks, (.+)$/, '$2, $1'),
  },
  'jack-in-the-box': {
    nx: 'jack-in-the-box',
    sections: {
      'Better for You': 'entrees',
      'Burgers & More': 'burgers',
      'Chicken & More': (n) => (/sandwich|club|wrap/i.test(n) ? 'sandwiches' : 'chicken'),
      Salads: 'salads',
      'Snacks & Sides': 'sides',
      Breakfast: 'breakfast',
      "Jack's Munchie Meals": null,
      'Old-Fashioned Shakes & Desserts': 'desserts',
      Kids: null,
      "Jack's Deals": 'sides',
      Cheeses: 'components',
      'Dipping Sauces': 'sauces',
      'Sandwich Sauces': 'sauces',
      Other: 'components',
      Beverages: 'drinks',
    },
    keep: (n, s) => s !== 'Beverages' || TOP_SODA.test(n) || /coffee|orange juice|milk|tea|lemonade/i.test(n),
  },
  whataburger: {
    nx: 'whataburger',
    sections: {
      Burgers: 'burgers',
      Chicken: (n) => (/sandwich|wrap/i.test(n) ? 'sandwiches' : 'chicken'),
      'All-Time Favorites & Seasonal Sandwiches': (n) => (/melt|burger/i.test(n) ? 'burgers' : 'sandwiches'),
      'Junior All-Time Favorites & Seasonal Sandwiches': (n) => (/melt|burger/i.test(n) ? 'burgers' : 'sandwiches'),
      'For The Kids': null,
      Salads: 'salads',
      Sides: 'sides',
      'Add-Ons': 'components',
      Condiments: 'sauces',
      'Dipping Sauces & Dressings': 'sauces',
      Breakfast: 'breakfast',
      'Orange Juice & Milk': 'drinks',
      'Coffee & Tea': 'drinks',
      Desserts: 'desserts',
      'Shakes & Malts': 'desserts',
      'Soft Drinks': 'drinks',
    },
    keep: (n, s) => s !== 'Soft Drinks' || TOP_SODA.test(n),
  },
  'dairy-queen': {
    nx: 'dairy-queen',
    sections: {
      'Limited Time': null,
      'Blizzard Treats': 'desserts',
      Shakes: 'desserts',
      'DQ Coffee Coolers': 'drinks',
      'Misty Slush': 'drinks',
      'Curl on Top Treats': 'desserts',
      Sundaes: 'desserts',
      Cones: 'desserts',
      'DQ Cakes': null,
      Novelties: 'desserts',
      'Premium Fruit Smoothies': 'drinks',
      'Julius Originals': 'drinks',
      'Mobile Add-Ons': null,
      'Supplemental Facts': null,
      Breakfast: 'breakfast',
      'Signature Stackburgers': 'burgers',
      'Chicken & Salads': (n) => (/salad/i.test(n) ? 'salads' : /sandwich/i.test(n) ? 'sandwiches' : 'chicken'),
      'Hot Dogs': 'sandwiches',
      "Kids' Meals": null,
      'Snacks & Sides': 'sides',
      'Dressing, Sauces & Dips': 'sauces',
      'Local Favorites': null,
      'MooLatte Frozen Beverages': 'drinks',
    },
    keep: (n, s) => (s !== 'Blizzard Treats' || !/, Mini$/i.test(n)) && !/basket/i.test(n),
  },
  'five-guys': {
    nx: 'five-guys',
    sections: {
      Meat: 'burgers',
      Bun: 'components',
      Fries: 'sides',
      Toppings: 'components',
      Milkshakes: 'desserts',
      'Mix-Ins': 'components',
      'Other Items': 'components',
    },
  },
  'raising-canes': {
    nx: 'raising-canes',
    sections: {
      'Individual Items': (n) => (/sauce/i.test(n) ? 'sauces' : /sandwich/i.test(n) ? 'sandwiches' : /fries|slaw|toast/i.test(n) ? 'sides' : 'chicken'),
      'Combination Meals': null,
      Drinks: 'drinks',
      Condiments: 'sauces',
    },
    keep: (n, s) => s !== 'Drinks' || (!/kid|gallon/i.test(n) && (TOP_SODA.test(n) || /lemonade|sweet tea|unsweet tea/i.test(n))),
  },
  wingstop: {
    nx: 'wingstop',
    sections: {
      'Classic (Bone-In) Wings': 'chicken',
      'Boneless Wings': 'chicken',
      'Boneless Tenders': 'chicken',
      'Chicken Sandwich': 'sandwiches',
      Sides: (n) => (/dip|ranch|sauce|blue cheese/i.test(n) ? 'sauces' : /brownie/i.test(n) ? 'desserts' : 'sides'),
      Beverages: 'drinks',
    },
    keep: (n, s) => s !== 'Beverages' || TOP_SODA.test(n) || /lemonade|tea/i.test(n),
  },
  'jersey-mikes': {
    nx: 'jersey-mikes-subs',
    sections: {
      'Cold Subs': 'sandwiches',
      'Hot Subs': 'sandwiches',
      'Sides, Drinks, & Desserts': (n) => (/cookie|brownie/i.test(n) ? 'desserts' : /chips/i.test(n) ? 'sides' : 'drinks'),
      Breakfast: 'breakfast',
      Miscellaneous: 'components',
      "Kid's Items": null,
    },
    // Keep default Seeded Italian bread + Bowl (sub in a tub) only so 858 combos shrink cleanly.
    keep: (n, s) => {
      if (s === 'Cold Subs' || s === 'Hot Subs') {
        if (/halal|gluten free|rosemary|whole wheat|wrap|pita/i.test(n)) return false;
        return /, Seeded Italian Bread, (Mini|Regular|Giant)$|, Bowl$/i.test(n) || !/, /.test(n);
      }
      if (s === 'Sides, Drinks, & Desserts') return !/water|energy|gatorade|izze|snapple|sobe/i.test(n);
      return true;
    },
  },
  'jimmy-johns': {
    nx: 'jimmy-johns',
    sections: {
      'Limited Time': null,
      'Toasted Sandwiches': 'sandwiches',
      Wraps: 'sandwiches',
      Favorites: 'sandwiches',
      Originals: 'sandwiches',
      'Little Johns': 'sandwiches',
      Gargantuan: 'sandwiches',
      'Plain Slims': 'sandwiches',
      Desserts: 'desserts',
      Sides: 'sides',
      Preview: null,
    },
  },
  // ───── Chunk 5 (pizza, burgers, bowls, convenience & coffee) ─────
  'little-caesars': {
    nx: 'little-caesars-pizza',
    sections: {
      'Large ExtraMostBestest Pizzas': 'pizza',
      'Large Specialty Pizzas': 'pizza',
      'Large Classic Pizzas': 'pizza',
      'Detroit-Style Deep Dish Pizzas': 'pizza',
      'Detroit-Style Deep Dish Specialty Pizzas': 'pizza',
      Sides: (n) => (/cookie|brownie/i.test(n) ? 'desserts' : /sauce cup/i.test(n) ? 'sauces' : 'sides'),
      'Caesar Wings': 'chicken',
      'Caesar Dips': 'sauces',
      'Thin Crust Pizzas': 'pizza',
      'Make it Stuffed Crust': 'components',
      'Custom Round Pizzas': 'components',
      'Custom Detroit-Style Deep Dish Pizzas': 'components',
    },
    keep: (n) => !/\bcrazy combo\b/i.test(n),
    rename: (n) => n.replace(/^Detroit-Style Deep Dish Pizzas Specialty, /, 'Detroit-Style Deep Dish, '),
  },
  'papa-johns': {
    nx: 'papa-johns',
    sections: {
      'Specialty Pizzas': 'pizza',
      'Papa Bowls': 'bowls',
      Papadias: 'sandwiches',
      Wings: 'chicken',
      Sides: 'sides',
      Desserts: 'desserts',
      'Dipping Sauces': 'sauces',
      Extras: 'components',
      Drinks: 'drinks',
      'Individual Ingredients': null,
    },
    keep: (n, s) => s !== 'Drinks' || (!/2 liter/i.test(n) && (TOP_SODA.test(n) || /lemonade|tea|water|milk/i.test(n))),
  },
  culvers: {
    nx: 'culvers',
    sections: {
      BUTTERBURGERS: 'burgers',
      'FRESH FROZEN CUSTARD': 'desserts',
      CHICKEN: (n) => (/sandwich/i.test(n) ? 'sandwiches' : 'chicken'),
      SEAFOOD: (n) => (/sandwich/i.test(n) ? 'sandwiches' : 'entrees'),
      SANDWICHES: (n) => (/dinner/i.test(n) ? 'entrees' : /burger/i.test(n) ? 'burgers' : 'sandwiches'),
      SALADS: 'salads',
      SIDES: 'sides',
      DRINKS: 'drinks',
      'LEMON ICE': 'desserts',
      "KIDS' MEALS": null,
      'SAUCES, DRESSINGS & CONDIMENTS': 'sauces',
      'Test and LTOs (Preview Only)': null,
    },
    keep: (n) => !/value basket/i.test(n),
  },
  zaxbys: {
    nx: 'zaxbys',
    sections: {
      Zalads: 'salads',
      Sandwiches: (n) => (/^add /i.test(n) ? 'components' : 'sandwiches'),
      'Most Popular': null,
      'Wings & Fingers': 'chicken',
      Treats: (n) => (/shake/i.test(n) ? 'drinks' : 'desserts'),
      Sauces: 'sauces',
      Dressings: 'sauces',
      Sides: 'sides',
      'Kids Meals': null,
      Drinks: 'drinks',
      'Catering Zalads': null,
      'Catering Platters & Sides': null,
    },
    keep: (n, s) => s !== 'Drinks' || (!/\bkidz\b/i.test(n) && (TOP_SODA.test(n) || /lemonade|tea|juice|milk|water/i.test(n))),
  },
  'shake-shack': {
    nx: 'shake-shack',
    sections: {
      Burgers: (n) => (/^(american cheese|avocado$|bacon \(|burger patty|cherry peppers|crispy onions|gluten free bun|lettuce|martin's potato roll|onion$|pickle$|pickled jalapenos|shacksauce|tomato$)/i.test(n) ? 'components' : 'burgers'),
      Chicken: (n) => (/sauce|mayonnaise|mustard|ranch/i.test(n) ? 'sauces' : /bites/i.test(n) ? 'chicken' : 'sandwiches'),
      Breakfast: 'breakfast',
      'Flat-Top Dogs': (n) => (/^add /i.test(n) ? 'components' : 'sandwiches'),
      Fries: 'sides',
      Shakes: 'desserts',
      Floats: 'desserts',
      'Cups & Sundaes': 'desserts',
      Drinks: 'drinks',
      'Beer, Wines & Cocktails': null,
      'Combo Meals': null,
    },
    keep: (n, s) => s !== 'Drinks' || TOP_SODA.test(n) || /lemonade|tea|coffee|milk|juice|water/i.test(n),
  },
  'in-n-out': {
    nx: 'in-n-out-burger',
    sections: {
      Hamburger: 'burgers',
      Cheeseburger: 'burgers',
      'Double-Double': 'burgers',
      Fries: 'sides',
      Shakes: 'desserts',
      Beverages: 'drinks',
    },
    keep: (n, s) => s !== 'Beverages' || (!/without ice/i.test(n) && (TOP_SODA.test(n) || /lemonade|tea|milk|hot cocoa|coffee/i.test(n))),
  },
  cava: {
    nx: 'cava-grill',
    sections: {
      'Curated Bowls': 'bowls',
      'Curated Pitas': 'sandwiches',
      'Greens & Grains': 'components',
      Mains: 'components',
      'Kids Meal': null,
      Toppings: 'components',
      'Dips & Spreads': 'sauces',
      Dressings: 'sauces',
      Sides: (n) => (/brownie|blondie|cookie/i.test(n) ? 'desserts' : 'sides'),
      Drinks: 'drinks',
    },
    keep: (n, s) => s !== 'Drinks' || (!/\(ca\)/i.test(n) && (TOP_SODA.test(n) || /tea|lemonade|agua|juice|hibiscus|cucumber|mint|lavender/i.test(n))),
  },
  sweetgreen: {
    nx: 'sweetgreen',
    sections: {
      'Signature Salads': 'salads',
      'Signature Bowls': 'bowls',
      'Signature Plates': 'entrees',
      'Signature Sides': 'sides',
      'Kids Meals': null,
      Dessert: 'desserts',
      Beverages: 'drinks',
      Bases: 'components',
      'Plus 1 Toppings': 'components',
      'Premium Ingredients': 'components',
      'Super Premium Ingredients': 'components',
      Dressings: 'sauces',
      'Online Exclusives': (n) => (/taco/i.test(n) ? 'tacos-burritos' : 'salads'),
    },
  },
  wawa: {
    nx: 'wawa',
    sections: {
      'Hot Beverages': 'drinks',
      'Iced Beverages': 'drinks',
      'Frozen Beverages': 'drinks',
      'Milkshakes & Desserts': (n) => (/shake/i.test(n) ? 'drinks' : 'desserts'),
      Smoothies: 'drinks',
      'Breakfast Sandwiches': 'breakfast',
      'Breakfast Burritos & Quesadillas': 'breakfast',
      'Breakfast Bowls': 'breakfast',
      'Breakfast Avocado Toast, Snack Wraps, Bakery & Sides': (n) => (/cookie|brownie|muffin|donut/i.test(n) ? 'desserts' : 'breakfast'),
      'Hoagies & Specialty Sandwiches': 'sandwiches',
      'Wraps and Snack & Go Wraps': 'sandwiches',
      'Quesadillas, Burritos & Tacos': 'tacos-burritos',
      Bowls: 'bowls',
      Salads: 'salads',
      'Snacks, Soups & Sides': (n) => (/sauce$/i.test(n) ? 'sauces' : 'sides'),
      'Pizza & Personal Pizza': 'pizza',
      Burgers: 'burgers',
      Kids: null,
    },
    keep: (n) => !/^create your own /i.test(n),
  },
  sheetz: {
    nx: 'sheetz',
    sections: {
      'Self-serv Coffee': 'drinks',
      MTO: null,
      SBC: null,
      'Appz & Sidez': 'sides',
      Breakfast: 'breakfast',
      Burgerz: (n) => (/burger/i.test(n) ? 'burgers' : 'components'),
      Chicken: (n) => (/wrap|sandwich|chicken$/i.test(n) ? 'sandwiches' : /dressing|cheese/i.test(n) ? 'components' : 'chicken'),
      'Dogz, Bratz & Sausage': 'sandwiches',
      'Eat Shmart': (n) => (/bowl/i.test(n) ? 'bowls' : /mustard/i.test(n) ? 'sauces' : /quesadilla/i.test(n) ? 'tacos-burritos' : 'entrees'),
      MexAmerican: (n) => (/tortilla/i.test(n) ? 'components' : /nacho/i.test(n) ? 'sides' : 'tacos-burritos'),
      'Pizza Flatz': (n) => (/cheese|whirl/i.test(n) ? 'components' : 'pizza'),
      Saladz: (n) => (/salad/i.test(n) ? 'salads' : /dressing/i.test(n) ? 'sauces' : 'components'),
      'Sliderz & Shnack Wrapz': (n) => (/slider|wrap/i.test(n) ? 'sandwiches' : 'components'),
      'Subz, Sandwiches & Wrapz': (n) => (/sub|sandwich|wrap|panini/i.test(n) ? 'sandwiches' : /dressing/i.test(n) ? 'sauces' : 'components'),
      'Extra Dipperz': 'sauces',
      'Hot Drinks': 'drinks',
      'Iced Drinks': 'drinks',
      'Frozen Drinks': 'drinks',
      'Fizz City Soda': 'drinks',
      'Bakery Case Items': 'desserts',
      'Hot Cart Items': (n) => (/pizza/i.test(n) ? 'pizza' : 'sides'),
      'FUB & FCB': 'drinks',
    },
    keep: (n, s) => s !== 'Fizz City Soda' || TOP_SODA.test(n),
  },
  'dutch-bros': {
    nx: 'dutch-bros-coffee',
    sections: {
      'Dutch Faves': 'drinks',
      'Coffee Classics': 'drinks',
      'Protein Coffee': 'drinks',
      'Rebel Energy Drink': 'drinks',
      "Poppin' Boba": 'drinks',
      'Dutch Cocoa': 'drinks',
      Chai: 'drinks',
      'Blended Freeze': 'drinks',
      Shakes: 'desserts',
      'Sparkling Soda': 'drinks',
      'Dr. Dutch': 'drinks',
      Lemonade: 'drinks',
      Tea: 'drinks',
      Smoothie: 'drinks',
      Toppings: 'components',
      Espresso: 'drinks',
      'White Chocolate Lavender': 'drinks',
      'Strawberry Lavender': 'drinks',
      'Team Sweet': 'drinks',
      'Team Sour': 'drinks',
      Snacks: 'sides',
      "Eats N' Sweets": 'desserts',
    },
  },
  'tim-hortons': {
    nx: 'tim-hortons',
    sections: {
      'Featured Items': (n) => (/donut|timbit|cookie/i.test(n) ? 'desserts' : /latte|coffee|tea|cocoa|chiller|cold brew|capp|red bull|timsboost/i.test(n) ? 'drinks' : 'breakfast'),
      'Hot Beverages': 'drinks',
      'Cold Beverages': 'drinks',
      'Donuts & Timbits': 'desserts',
      Breakfast: 'breakfast',
      Bagels: (n) => (/bulk cream cheese/i.test(n) ? 'components' : 'breakfast'),
      Lunch: (n) => (/chili|chips/i.test(n) ? 'sides' : 'sandwiches'),
      'Baked Goods': 'desserts',
    },
    rename: (n) => n.replace(/^Featured Items, /, ''),
  },
  'krispy-kreme': {
    nx: 'krispy-kreme',
    sections: {
      Doughnuts: 'desserts',
      'Coffee & Drinks - Hot Coffee & Espresso': 'drinks',
      'Coffee & Drinks - Iced Coffee & Espresso': 'drinks',
      'Coffee & Drinks - Frozen Coffees': 'drinks',
      'Coffee & Drinks - Chillers': 'drinks',
      'Coffee & Drinks - Hot Chocolate': 'drinks',
      'Coffee & Drinks - Brew Box': null,
    },
    keep: (n) => !/\b24 ct\b/i.test(n),
  },
  // ───── Chunk 6 (sit-down & regional chains) ─────
  'olive-garden': {
    nx: 'olive-garden',
    sections: {
      Appetizers: (n) => (/sauce only|^dipping sauces/i.test(n) ? 'sauces' : 'sides'),
      'Soups, Salad & Breadsticks': (n) => (/salad/i.test(n) ? 'salads' : /dressing/i.test(n) ? 'sauces' : 'sides'),
      'Create Your Own Pasta': 'components',
      'Lunch-Sized Favorites': (n) => (/, add /i.test(n) ? 'components' : 'entrees'),
      'Dinner Entrees': (n) => (/, add /i.test(n) ? 'components' : 'entrees'),
      'Lighter/Piccolo Portions': (n) => (/, add /i.test(n) ? 'components' : 'entrees'),
      Sides: 'sides',
      Desserts: 'desserts',
      'Gluten Sensitive Menu': null,
      'Non-Alcoholic Drinks': 'drinks',
      'Take Home Entrees': 'entrees',
      'To Go Soups & Salad': (n) => (/salad/i.test(n) ? 'salads' : 'sides'),
    },
    match: [[/^(Kids Menu|Drinks - (Cocktails|Sangrias|Wines|Beers)|Catering)/, null]],
    keep: (n, s) => s !== 'Non-Alcoholic Drinks' || TOP_SODA.test(n) || /tea|coffee|cappuccino|lemonade|milk|juice|water|espresso|latte/i.test(n),
  },
  applebees: {
    nx: 'applebees',
    sections: {
      'Limited Time Offers': null,
      Appetizers: (n) => (/wings/i.test(n) ? 'chicken' : 'sides'),
      'Side Salads & Soups': (n) => (/salad/i.test(n) ? 'salads' : 'sides'),
      'Steaks & Ribs': 'entrees',
      Chicken: (n) => (/tenders/i.test(n) ? 'chicken' : 'entrees'),
      Seafood: 'entrees',
      Salads: 'salads',
      Pasta: 'entrees',
      Bowls: 'bowls',
      Burgers: 'burgers',
      'Sandwiches & More': 'sandwiches',
      Desserts: 'desserts',
      'Sides & Extras': 'sides',
      'Kids Menu': null,
      Beverages: 'drinks',
      'Alcoholic Beverages': null,
      Catering: null,
    },
    keep: (n, s) => s !== 'Beverages' || (!/dirty fountain/i.test(n) && (TOP_SODA.test(n) || /lemonade|tea|coffee|milk|juice/i.test(n))),
  },
  'buffalo-wild-wings': {
    nx: 'buffalo-wild-wings',
    sections: {
      'Wing Combos, Veggies & Dips': (n) => (/dressing|dip|ranch|honey mustard/i.test(n) ? 'sauces' : /combo/i.test(n) ? null : 'sides'),
      'Sauces & Dry Rubs': 'sauces',
      Tenders: 'chicken',
      'Bar Food': (n) => (/, add /i.test(n) ? 'components' : /wings/i.test(n) ? 'chicken' : 'sides'),
      Burgers: (n) => (/^burger topping/i.test(n) ? (/ketchup|mayo|mustard/i.test(n) ? 'sauces' : 'components') : /patty/i.test(n) ? 'components' : 'burgers'),
      Sandwiches: (n) => (/add /i.test(n) ? 'components' : /tacos/i.test(n) ? 'tacos-burritos' : 'sandwiches'),
      Quesadillas: (n) => (/, add /i.test(n) ? 'components' : /accompaniments/i.test(n) ? 'sauces' : 'tacos-burritos'),
      'Sides & Substitutions': (n) => (/topping|sub|add /i.test(n) ? 'components' : 'sides'),
      'Big Salads & Wraps': (n) => (/^salad dressings, /i.test(n) ? 'sauces' : /wrap/i.test(n) ? 'sandwiches' : 'salads'),
      Kids: null,
      Sweets: (n) => (/accompaniments/i.test(n) ? 'sauces' : 'desserts'),
      Breakfast: 'breakfast',
      'Sodas & More': 'drinks',
      Mixers: null,
      Cocktails: null,
      Wine: null,
      'Spirit-Free Beverages': 'drinks',
    },
    match: [[/^Party Menu/, null]],
    keep: (n, s) => s !== 'Sodas & More' || TOP_SODA.test(n) || /lemonade|tea|juice|water|coffee/i.test(n),
  },
  ihop: {
    nx: 'ihop',
    sections: {
      'Limited Time Offers': null,
      Pancakes: 'breakfast',
      Crepes: 'breakfast',
      Waffles: 'breakfast',
      'Thick N Fluffy French Toast': 'breakfast',
      'Stuffed French Toast': 'breakfast',
      Combos: 'breakfast',
      Omelettes: 'breakfast',
      'Eggs Benedicts': 'breakfast',
      'Hearty Classics': 'breakfast',
      Appetizers: (n) => (/wings/i.test(n) ? 'chicken' : 'sides'),
      'Ultimate Steakburgers': 'burgers',
      'Hand-Crafted Sandwiches': 'sandwiches',
      'Fresh Salads & Soups': (n) => (/salad/i.test(n) ? 'salads' : 'sides'),
      Entrees: 'entrees',
      'IHOP Value Menu': (n) => (/blt|sandwich/i.test(n) ? 'sandwiches' : 'breakfast'),
      Platters: 'entrees',
      Kids: null,
      '55+ Menu': null,
      Desserts: 'desserts',
      Sides: 'sides',
      Beverages: 'drinks',
      Milkshakes: 'desserts',
      'Syrup Caddy': 'sauces',
      'Family Feasts': null,
      Catering: null,
    },
    keep: (n, s) => {
      if (/^build your combo/i.test(n)) return false;
      if (s === 'Beverages') return TOP_SODA.test(n) || /milk|juice|coffee|tea|hot chocolate|lemonade|water/i.test(n);
      return true;
    },
  },
  dennys: {
    nx: 'dennys',
    sections: {
      '55+ Meals': null,
      Condiments: 'sauces',
      Desserts: 'desserts',
      'Drinks & Shakes': (n) => (/shake/i.test(n) ? 'desserts' : 'drinks'),
      'Build Your Own Grand Slam': 'components',
      Slams: 'breakfast',
      Pancakes: 'breakfast',
      Crepes: 'breakfast',
      Omelettes: 'breakfast',
      'Build Your Own Omelette': 'components',
      'Signature Breakfasts': 'breakfast',
      'A la Carte Breakfast Sides': 'sides',
      Soups: 'sides',
      Salads: 'salads',
      Starters: (n) => (/wings/i.test(n) ? 'chicken' : 'sides'),
      'Melts & Handhelds': 'sandwiches',
      'A la Carte Dinner Sides': 'sides',
      Burgers: (n) => (/patty|chicken breast/i.test(n) ? 'components' : 'burgers'),
      Dinners: 'entrees',
      'Dinner Sides': 'sides',
    },
    match: [[/^Kids'/, null]],
  },
  'cracker-barrel': {
    nx: 'cracker-barrel',
    sections: {
      'Cracker Barrel Classics': 'breakfast',
      'Hot off the Griddle': 'breakfast',
      "Upgrades for Momma's & Grandma's": 'components',
      Syrups: 'sauces',
      'Hearty Country Mornings': 'breakfast',
      'Sunrise Specials': 'breakfast',
      'Bagel Bites': 'sides',
      'Breakfast Sides': 'sides',
      'Breakfast Meats': 'breakfast',
      'Breakfast Miscellaneous': 'components',
      'The Daily Dish': 'entrees',
      'Cracker Barrel Favorites': 'entrees',
      'Cracker Barrel Samplers': 'entrees',
      'Signature Fried Chicken': 'chicken',
      'Early Dinner Deals': 'entrees',
      'Home Cooked Classics': 'entrees',
      'Southern Suppers': 'entrees',
      "Vegetables n' Sides": 'sides',
      'Barrel Bites': 'sides',
      'Weekday Lunch Features': 'entrees',
      'Country Salads': 'salads',
      "Sandwich n' Burger Platters": (n) => (/burger/i.test(n) ? 'burgers' : 'sandwiches'),
      'Hot Soups': 'sides',
      'Salad Dressing': 'sauces',
      Miscellaneous: (n) => (/sauce|bbq|ranch|mustard|sour cream|tartar|cocktail|cranberry/i.test(n) ? 'sauces' : 'components'),
      Beverages: 'drinks',
      "Beer n' Wine": null,
      "Mimosas n' More": null,
      Desserts: 'desserts',
    },
    match: [[/^(Kid's|Family Meal)/, null]],
  },
  'red-robin': {
    nx: 'red-robin',
    sections: {
      Appetizers: (n) => (/chicken bites/i.test(n) ? 'chicken' : /sauce with /i.test(n) ? 'sauces' : 'sides'),
      'Bottomless Beverages': 'drinks',
      'Energy Drinks': 'drinks',
      'Our Burgers': 'burgers',
      'Veggie & More': 'burgers',
      'Tavern Burgers': 'burgers',
      Beer: null,
      'From the Bar': null,
      Wine: null,
      Entrees: 'entrees',
      'Sandwiches & Wraps': 'sandwiches',
      'Salads & Soups': (n) => (/salad|caesar/i.test(n) ? 'salads' : 'sides'),
      'Salad Dressings': 'sauces',
      'Substitutions & Sides': (n) => (/^add /i.test(n) ? 'components' : 'sides'),
      'Fun with Buns': 'components',
      'Pick Your Protein': 'components',
      Cheeses: 'components',
      'Dipping Sauces': 'sauces',
      'Kids Menu': null,
      'Milkshakes & Malts': 'desserts',
      Desserts: 'desserts',
    },
    keep: (n, s) => {
      if (s === 'Milkshakes & Malts' && /boozy|whiskey/i.test(n)) return false;
      if (s === 'Bottomless Beverages') return TOP_SODA.test(n) || /lemonade|tea|milk|juice|coffee/i.test(n);
      return true;
    },
  },
  'the-cheesecake-factory': {
    nx: 'cheesecake-factory',
    sections: {
      'Zero Proof Cocktails': 'drinks',
      'Non-Alcoholic Specialty Sodas': 'drinks',
      'Small Plates & Snacks': 'sides',
      Appetizers: 'sides',
      Soups: 'sides',
      'Flatbread Pizzas': 'pizza',
      Glamburgers: (n) => (/fries|salad/i.test(n) ? 'sides' : 'burgers'),
      Salads: 'salads',
      'Salad Additions': 'components',
      'Salad Dressings & Condiments': 'sauces',
      'Lunch Specials': 'entrees',
      'Lunch Soup & Salad': 'salads',
      'Lunch Salads': 'salads',
      'Lunch Flatbread Pizza & Salad': 'pizza',
      'Lunch Pasta': 'entrees',
      'Lunch Chicken Specials': 'entrees',
      'Lunch Favorites': 'entrees',
      'Lunch Salmon': 'entrees',
      Sandwiches: (n) => (/salad$/i.test(n) ? 'sides' : 'sandwiches'),
      Specialties: 'entrees',
      Pasta: 'entrees',
      'Fish & Seafood': 'entrees',
      'Steaks & Chops': 'entrees',
      'Side Dishes': 'sides',
      'Eggs & Omelettes': 'breakfast',
      'Factory Create An Omelette': 'components',
      'Breakfast Accompaniments': 'components',
      'Saturday & Sunday Brunch': 'breakfast',
      Cheesecakes: 'desserts',
      'Cheesecakes & Desserts': 'desserts',
      'Specialty Desserts': 'desserts',
      'Ice Cream Delights': 'desserts',
      'Creamy Milkshakes': 'desserts',
      'Iced & Frozen Drinks': 'drinks',
      'Hot Drinks & Espressos': 'drinks',
      Beverages: 'drinks',
      'Specials Card Bites': 'sides',
      'Specials Card Bowls': 'bowls',
      'SkinnyLicious Small Plates & Appetizers': 'sides',
      'SkinnyLicious Salads': 'salads',
      'SkinnyLicious Burgers & Sandwiches': (n) => (/burger/i.test(n) ? 'burgers' : 'sandwiches'),
      'SkinnyLicious Tacos': 'tacos-burritos',
      'SkinnyLicious Specialties': 'entrees',
    },
    match: [
      [/^(All Day Brunch Cocktails|Specialty Drinks|Island Favorites|Margaritas|Whiskey Cocktails|Beers|Sparkling Wine|White Wine|Red Wine|SkinnyLicious Cocktails|Kids'|Happy Hour|Selected Well Drinks|Gluten Free)/, null],
    ],
    keep: (n) => !/\((HI|PR|UT)\)/i.test(n),
  },
  'moes-southwest-grill': {
    nx: 'moes-southwest-grill',
    sections: {
      Burritos: 'components',
      'Junior Burritos': 'components',
      Bowls: 'components',
      Stacks: 'components',
      Quesadillas: 'components',
      Tacos: 'components',
      Nachos: 'components',
      Salads: 'components',
      Kids: null,
      Sides: (n) => (/guacamole|queso|ranch|sauce|sour cream|vinaigrette|pico/i.test(n) ? 'sauces' : 'sides'),
      Salsas: 'sauces',
      Desserts: 'desserts',
    },
  },
  'del-taco': {
    nx: 'del-taco',
    sections: {
      Tacos: 'tacos-burritos',
      'Classic Burritos': 'tacos-burritos',
      'Epic Burritos': 'tacos-burritos',
      Quesadillas: 'tacos-burritos',
      'Nachos & Chips': 'sides',
      'Burgers & Fries': (n) => (/chicken/i.test(n) ? 'chicken' : /burger/i.test(n) ? 'burgers' : 'sides'),
      Breakfast: 'breakfast',
      'Shakes & Desserts': 'desserts',
      'Sauce Packets': 'sauces',
      Drinks: 'drinks',
      'Fountain Drinks': 'drinks',
    },
    keep: (n, s) => s !== 'Fountain Drinks' || TOP_SODA.test(n) || /lemonade|tea/i.test(n),
  },
  bojangles: {
    nx: 'bojangles',
    sections: {
      Biscuits: (n) => (/^add /i.test(n) ? 'components' : 'breakfast'),
      Sandwiches: 'sandwiches',
      Salads: 'salads',
      Sweets: 'desserts',
      "Kids' Meal": null,
      Chicken: 'chicken',
      "Fixin's": 'sides',
      Bowls: 'bowls',
      'Dipping Sauces': 'sauces',
      'Salad Dressing': (n) => (/croutons/i.test(n) ? 'components' : 'sauces'),
      'Sweet Treats': 'desserts',
      Drinks: 'drinks',
      'Legendary Iced Tea': 'drinks',
    },
    keep: (n, s) => {
      if (s === "Fixin's" && /picnic/i.test(n)) return false;
      if (s === 'Legendary Iced Tea' && /half gallon/i.test(n)) return false;
      if (s === 'Drinks') return TOP_SODA.test(n) || /cheerwine|tea|lemonade|coffee|milk|juice/i.test(n);
      return true;
    },
  },
  'firehouse-subs': {
    nx: 'firehouse-subs',
    sections: {
      'Hot Specialty Subs': 'sandwiches',
      'Single Meat Subs': 'sandwiches',
      'Cold Subs': 'sandwiches',
      'Chopped Salads': 'salads',
      'Salad Add-On Toppings': 'components',
      'Salad Dressings': 'sauces',
      Soups: 'sides',
      'Sides & Chips': (n) => (/brownie|cookie/i.test(n) ? 'desserts' : 'sides'),
      "Kid's Subs": null,
      'Catering Salad Platters': null,
      'Catering Sub Platters': null,
      'Boxed Lunches': null,
      'Kids Beverages': null,
    },
    match: [
      [/^(Large|Medium|Small) Sub (Bread|Cheese|Meats|Toppings|Add-On Toppings)$/, 'components'],
      [/^(Large|Medium|Small) Sub Condiments$/, 'sauces'],
      [/^\d+ oz Beverages$/, 'drinks'],
    ],
    keep: (n, s) => {
      if (!/^\d+ oz Beverages$/.test(s)) return true;
      if (/ with (Cherry|Vanilla|Lemon|Lime|Orange|Raspberry|Cherry Vanilla)$/.test(n)) return false;
      return TOP_SODA.test(n) || /lemonade|tea|water/i.test(n);
    },
    rename: (n, s) => {
      const m = s.match(/^(Large|Medium|Small) Sub /);
      if (m) return `${n} (${m[1]} sub)`;
      const oz = s.match(/^(\d+) oz Beverages$/);
      return oz ? `${n} (${oz[1]} oz)` : n;
    },
  },
  'tropical-smoothie-cafe': {
    nx: 'tropical-smoothie-cafe',
    sections: {
      Smoothies: 'drinks',
      'Kids Smoothies': null,
      Supplements: 'components',
      'Fresh Add-Ins': 'components',
      'Bottled Beverages': 'drinks',
      'Tropic Bowls': 'bowls',
      Breakfast: 'breakfast',
      'Wraps & Bowls': (n) => (/bowl/i.test(n) ? 'bowls' : 'sandwiches'),
      Sandwiches: 'sandwiches',
      Flatbreads: 'sandwiches',
      Dillas: 'tacos-burritos',
      'Toasted Snack Rolls': 'sides',
      'Kids Food Items': null,
      Sides: 'sides',
      Cookies: 'desserts',
      'Limited Time': null,
    },
  },
};

/** Never in a chain's list: meals and kids' meals (log the parts), alcohol, Canada-only, limited-time. */
const SKIP = /\bmeal\b|happy meal|\bkids?\b|canada|limited time|\(lto\)/i;

const decode = (s: string): string =>
  cleanName(
    s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&#145;|&#146;/g, "'")
      .replace(/&#147;|&#148;/g, '"'),
  );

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
