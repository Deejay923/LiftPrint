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
