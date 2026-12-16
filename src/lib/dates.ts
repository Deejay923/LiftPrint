/** Local calendar dates as 'YYYY-MM-DD'. Never use toISOString() for these: it's UTC. */

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toLocalDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  const d = parseLocalDate(date);
  d.setDate(d.getDate() + days);
  return toLocalDate(d);
}

/** Whole days from a to b (b - a), DST-safe. */
export function daysBetween(a: string, b: string): number {
  const ms = parseLocalDate(b).getTime() - parseLocalDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** weekStart: 0 = Sunday, 1 = Monday. */
export function startOfWeek(date: string, weekStart: number): string {
  const d = parseLocalDate(date);
  const diff = (d.getDay() - weekStart + 7) % 7;
  return addDays(date, -diff);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function formatDateLabel(date: string, today: string = toLocalDate()): string {
  const diff = daysBetween(date, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  return parseLocalDate(date).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Timer-style entry: the last two digits are seconds, the two before are minutes, the rest hours.
 * "190" is 1:90, i.e. 150 s.
 */
function timerParts(digits: string): { h: number; m: number; s: number } {
  return { h: Number(digits.slice(0, -4)), m: Number(digits.slice(-4, -2)), s: Number(digits.slice(-2)) };
}

export function timerDigitsToSeconds(digits: string): number {
  const { h, m, s } = timerParts(digits);
  return h * 3600 + m * 60 + s;
}

export function secondsToTimerDigits(totalSeconds: number): string {
  return formatDuration(totalSeconds).replace(/:/g, '').replace(/^0+(?=\d)/, '');
}

/** What's on screen while typing: "13" → "0:13", "190" → "1:90" (not yet carried over). */
export function formatTimerDigits(digits: string): string {
  const { h, m, s } = timerParts(digits);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** "9:05 AM": a wall-clock time for notifications and banners. */
export function formatClockTime(d: Date): string {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}
