/** Case- and punctuation-insensitive match on every word, so "db row" finds "Row (Dumbbell)". */
export function matchesSearch(name: string, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  const hay = norm(name).replace(/\bdumbbell\b/g, 'dumbbell db').replace(/\bbarbell\b/g, 'barbell bb');
  return norm(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}
