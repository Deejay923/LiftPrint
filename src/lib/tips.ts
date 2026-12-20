/**
 * Today's tips (stage 7c, plan G1-G4). Pure: src/db/tips.ts gathers the inputs.
 * At most 2 tips show, warnings first. Every threshold is a first guess to tune after a week of use.
 * Active calories are never an input (they're inaccurate and stay out of the food budget).
 */
import { addDays, daysBetween, startOfWeek, toLocalDate } from '@/lib/dates';
import { LOWER_IS_BETTER, chartMetrics, sessionValue, type Session } from '@/lib/exerciseStats';
import type { PrExercise, PrSet } from '@/lib/prs';
import { hardSetsByMuscle, type TrainingSet } from '@/lib/progressStats';
import { formatKcal } from '@/lib/nutrition';

/** In priority order: warnings first, the positive note last. */
export const TIP_RULES = ['untrained', 'recovery', 'protein', 'calories', 'stall', 'streak'] as const;
export type TipRule = (typeof TIP_RULES)[number];

export const TIP_RULE_LABEL: Record<TipRule, { title: string; detail: string }> = {
  untrained: { title: 'Muscle groups left out', detail: 'A big muscle group you haven\'t trained for a week.' },
  recovery: { title: 'Rest days', detail: 'You trained 7 days in a row.' },
  protein: { title: 'Protein in the evening', detail: 'From 6 pm, when you are well short of your protein goal.' },
  calories: { title: 'Yesterday\'s calories', detail: 'A day far from your calorie goal.' },
  stall: { title: 'Stalled lifts', detail: 'A lift that hasn\'t gone up in 3 sessions.' },
  streak: { title: 'Consistency', detail: 'A positive note after weeks of regular training.' },
};

export const MAX_TIPS = 2;
/** Hours: protein tips start at 18:00. */
export const PROTEIN_TIP_HOUR = 18;

/** Major groups for the "untrained" rule (plan G1). */
export const TIP_GROUPS: { key: string; label: string; muscles: string[] }[] = [
  { key: 'chest', label: 'Chest', muscles: ['chest'] },
  { key: 'back', label: 'Back', muscles: ['lats', 'upper_back'] },
  { key: 'shoulders', label: 'Shoulders', muscles: ['shoulders'] },
  { key: 'quads', label: 'Quads', muscles: ['quads'] },
  { key: 'hamstrings', label: 'Hamstrings', muscles: ['hamstrings'] },
  { key: 'glutes', label: 'Glutes', muscles: ['glutes'] },
  { key: 'biceps', label: 'Biceps', muscles: ['biceps'] },
  { key: 'triceps', label: 'Triceps', muscles: ['triceps'] },
];

/** How far back "untrained" looks before it says "over 8 weeks". */
export const UNTRAINED_WINDOW_DAYS = 56;

export interface StallCandidate {
  exerciseId: string;
  name: string;
  ex: PrExercise;
  /** Sessions in the last 8 weeks, oldest first. */
  sessions: Session<PrSet>[];
}

export interface TipInputs {
  /** Only the hour is read (protein rule). */
  now: Date;
  today: string;
  weekStart: number;
  /** Completed strength sets of finished workouts in the last 8 weeks (secondary muscles included). */
  sets: readonly TrainingSet[];
  /**
   * Training days (src/db/progress.ts trainingDays: a finished workout with a completed set),
   * local dates, any order; at least the last 12 weeks. The weekly score counts the same days.
   */
  workoutDates: readonly string[];
  /** Training days per week that count for the streak: the weekly workouts target (0 = off). */
  streakTarget: number;
  /** Today's food: null when nothing is logged. */
  eatenToday: { protein: number } | null;
  goalProtein: number;
  /** Yesterday's food and goal; meals = how many of the 4 meals have entries. */
  yesterday: { kcal: number; meals: number; goalKcal: number } | null;
  stall: readonly StallCandidate[];
}

export interface Tip {
  /** `<rule>` or `<rule>:<subject>`; what Dismiss records. */
  id: string;
  rule: TipRule;
  text: string;
  /** Tap-through, when the tip has a place to go. */
  action?: { label: string; exerciseId: string };
}

export interface TipPrefs {
  /** Hidden for the day they were dismissed on. */
  dismissed: { date: string; ids: readonly string[] };
  off: readonly TipRule[];
}

/* ───────── untrained ───────── */

/** The latest date each muscle did a hard set, secondary work included (0.5 counts). */
export function lastTrainedByMuscle(sets: readonly TrainingSet[]): Record<string, string> {
  const byDate = new Map<string, TrainingSet[]>();
  for (const s of sets) {
    const list = byDate.get(s.date);
    if (list) list.push(s);
    else byDate.set(s.date, [s]);
  }
  const out: Record<string, string> = {};
  for (const [date, list] of byDate) {
    for (const m of Object.keys(hardSetsByMuscle(list))) {
      if (!out[m] || out[m] < date) out[m] = date;
    }
  }
  return out;
}

function untrainedTips(i: TipInputs): Tip[] {
  const recent = i.workoutDates.filter((d) => d <= i.today && daysBetween(d, i.today) < 14).length;
  if (recent < 2) return [];
  const last = lastTrainedByMuscle(i.sets);
  const found: { key: string; label: string; days: number | null }[] = [];
  for (const g of TIP_GROUPS) {
    const dates = g.muscles.map((m) => last[m]).filter((d): d is string => !!d);
    const latest = dates.sort().pop();
    const days = latest ? daysBetween(latest, i.today) : null;
    // 0 hard sets in the last 7 days (today and the 6 before) = 7 or more days since.
    if (days == null || days >= 7) found.push({ key: g.key, label: g.label, days });
  }
  // Longest gap first; a group with no work in the whole window is the longest.
  const gap = (g: { days: number | null }) => (g.days == null || g.days > UNTRAINED_WINDOW_DAYS ? Infinity : g.days);
  found.sort((a, b) => gap(b) - gap(a));
  return found.map((g) => ({
    id: `untrained:${g.key}`,
    rule: 'untrained',
    text:
      g.days == null || g.days > UNTRAINED_WINDOW_DAYS
        ? `${g.label} haven't been trained in over 8 weeks.`
        : `${g.label} haven't been trained in ${g.days} days.`,
  }));
}

/* ───────── recovery ───────── */

/** Days in a row with training, counted back from today (or from yesterday if today has none). */
export function workoutRun(dates: readonly string[], today: string): number {
  const set = new Set(dates);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

export const RECOVERY_DAYS = 7;

function recoveryTips(i: TipInputs): Tip[] {
  const run = workoutRun(i.workoutDates, i.today);
  if (run < RECOVERY_DAYS) return [];
  return [
    {
      id: 'recovery',
      rule: 'recovery',
      text: `You've trained ${run} days in a row. A rest day, or a light one, helps you recover and keep progressing.`,
    },
  ];
}

/* ───────── protein ───────── */

export const PROTEIN_SHARE = 0.7;

function proteinTips(i: TipInputs): Tip[] {
  if (i.now.getHours() < PROTEIN_TIP_HOUR) return [];
  if (!i.eatenToday || i.goalProtein <= 0) return [];
  if (i.eatenToday.protein >= i.goalProtein * PROTEIN_SHARE) return [];
  const left = Math.round(i.goalProtein - i.eatenToday.protein);
  return [
    { id: 'protein', rule: 'protein', text: `${left} g protein left today. Quick ideas: Greek yogurt, a shake, chicken.` },
  ];
}

/* ───────── calories ───────── */

export const CALORIE_BAND = 0.2;

function calorieTips(i: TipInputs): Tip[] {
  const y = i.yesterday;
  if (!y || y.meals < 2 || y.goalKcal <= 0) return [];
  const ratio = y.kcal / y.goalKcal;
  if (ratio >= 1 - CALORIE_BAND && ratio <= 1 + CALORIE_BAND) return [];
  return [
    {
      id: 'calories',
      rule: 'calories',
      text: `Yesterday was ${formatKcal(y.kcal)} kcal against ${formatKcal(y.goalKcal)}. One day doesn't matter; the week does.`,
    },
  ];
}

/* ───────── stall ───────── */

export const STALL_MIN_SESSIONS = 4;
export const STALL_RECENT_DAYS = 14;

interface Stalled {
  c: StallCandidate;
  lastImproved: string;
}

/**
 * Lifts with at least 4 sessions in the window, the newest within 14 days, where none of the last 3
 * sessions beat the one before them on the main chart metric. A tie is no progress. Strength only.
 * The one that last improved longest ago comes first.
 */
export function stalledExercises(candidates: readonly StallCandidate[], today: string): StallCandidate[] {
  const out: Stalled[] = [];
  for (const c of candidates) {
    const metric = chartMetrics(c.ex)[0];
    if (metric === 'duration' || metric === 'distance' || metric === 'carry') continue;
    const lower = LOWER_IS_BETTER.has(metric);
    const pts: { date: string; v: number }[] = [];
    for (const s of c.sessions) {
      const v = sessionValue(c.ex, s.sets, metric);
      if (v != null) pts.push({ date: s.startedAt, v });
    }
    if (pts.length < STALL_MIN_SESSIONS) continue;
    const newest = toLocalDate(new Date(pts[pts.length - 1].date));
    if (daysBetween(newest, today) > STALL_RECENT_DAYS) continue;
    const better = (a: number, b: number) => (lower ? a < b : a > b);
    const ref = pts[pts.length - 4].v;
    if (pts.slice(-3).some((p) => better(p.v, ref))) continue;
    let lastImproved = pts[0].date;
    for (let k = 1; k < pts.length; k += 1) {
      if (better(pts[k].v, pts[k - 1].v)) lastImproved = pts[k].date;
    }
    out.push({ c, lastImproved });
  }
  out.sort((a, b) => a.lastImproved.localeCompare(b.lastImproved));
  return out.map((s) => s.c);
}

function stallTips(i: TipInputs): Tip[] {
  return stalledExercises(i.stall, i.today).map((c) => ({
    id: `stall:${c.exerciseId}`,
    rule: 'stall',
    text: `${c.name} hasn't gone up in 3 sessions. Try a lighter week (about 10% less), then build back up, or swap in a variation for a few weeks.`,
    action: { label: 'View exercise', exerciseId: c.exerciseId },
  }));
}

/* ───────── streak ───────── */

const MAX_STREAK_WEEKS = 12;

/**
 * Finished weeks in a row (by week start, the current week excluded) with at least `target`
 * training days. Two workouts on one day are one day.
 */
export function weekStreak(dates: readonly string[], today: string, weekStart: number, target: number): number {
  if (target < 1) return 0;
  const days = [...new Set(dates)];
  const thisWeek = startOfWeek(today, weekStart);
  let n = 0;
  for (let w = 1; w <= MAX_STREAK_WEEKS; w += 1) {
    const from = addDays(thisWeek, -7 * w);
    const to = addDays(from, 6);
    const count = days.filter((d) => d >= from && d <= to).length;
    if (count < target) break;
    n += 1;
  }
  return n;
}

function streakTips(i: TipInputs): Tip[] {
  const n = weekStreak(i.workoutDates, i.today, i.weekStart, i.streakTarget);
  if (n < 2) return [];
  return [
    {
      id: 'streak',
      rule: 'streak',
      text: `${n} weeks in a row with ${i.streakTarget}+ training days. That consistency is what builds results.`,
    },
  ];
}

/* ───────── picking ───────── */

const RULE_FN: Record<TipRule, (i: TipInputs) => Tip[]> = {
  untrained: untrainedTips,
  recovery: recoveryTips,
  protein: proteinTips,
  calories: calorieTips,
  stall: stallTips,
  streak: streakTips,
};

/**
 * The tips to show: per rule the first candidate that isn't dismissed today (so a dismissed
 * hamstring tip lets the next-longest gap through, but a rule never fills both slots), rules in
 * priority order, rules the user switched off skipped, at most 2.
 */
export function pickTips(inputs: TipInputs, prefs: TipPrefs): Tip[] {
  const hidden = new Set(prefs.dismissed.date === inputs.today ? prefs.dismissed.ids : []);
  const out: Tip[] = [];
  for (const rule of TIP_RULES) {
    if (prefs.off.includes(rule)) continue;
    const tip = RULE_FN[rule](inputs).find((t) => !hidden.has(t.id));
    if (tip) out.push(tip);
    if (out.length === MAX_TIPS) break;
  }
  return out;
}
