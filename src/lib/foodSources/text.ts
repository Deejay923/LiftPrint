/** "CHEDDAR CHEESE" → "Cheddar Cheese". Mixed-case text is left alone. */
export function tidyCase(s: string): string {
  const t = s.trim();
  if (t !== t.toUpperCase() || t === t.toLowerCase()) return t;
  return t.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, p, c) => p + c.toUpperCase());
}

/**
 * Lowercase, accents off, punctuation → spaces, single-spaced: "Jalapeño, (raw)" → "jalapeno raw".
 * Shared by the bundled database (stored search text and the query) and online ranking, so all agree.
 */
export function normaliseForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The words of a query or a name, normalised: "Chicken, breast!" → ["chicken", "breast"]. */
export const searchWords = (s: string): string[] => normaliseForSearch(s).split(' ').filter(Boolean);

export const num =(v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
