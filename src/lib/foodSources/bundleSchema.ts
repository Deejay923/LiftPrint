/** Schema of the bundled USDA database. One string so the build script and tests create the same tables. */
export const bundleSchema = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS foods (
  fdc_id TEXT PRIMARY KEY,
  data_type TEXT,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  search TEXT NOT NULL,
  kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL,
  servings TEXT NOT NULL
);
`;

/** Restaurant menus, in the same file (D1 of the 6b-2 plan): one copy-and-check path for the whole bundle. */
export const restaurantSchema = `
CREATE TABLE IF NOT EXISTS restaurant_chains (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL,
  origin TEXT NOT NULL,
  retrieved TEXT NOT NULL,
  item_count INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS restaurant_foods (
  chain TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  serving TEXT NOT NULL,
  amount REAL, unit TEXT,
  kcal REAL NOT NULL, protein REAL NOT NULL, carbs REAL NOT NULL, fat REAL NOT NULL, fiber REAL,
  search TEXT NOT NULL,
  origin TEXT NOT NULL,
  PRIMARY KEY (chain, id)
);
`;
