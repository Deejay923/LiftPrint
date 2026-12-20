/**
 * Set schemes: named plans for an exercise's sets (how many, which type, reps, rest). Built-ins
 * live here with their guide text; custom schemes are rows in set_schemes. Picking a scheme
 * copies its sets into the workout or routine, so editing a scheme later changes nothing already
 * planned. Everything here is pure; src/db/schemes.ts does the reading and writing.
 */
import type { LogType, SetType } from '@/db/types';
import type { PlannedSet } from '@/db/workouts';
import { formatDuration } from '@/lib/dates';
import { isCompound, isUnilateral, type ExerciseFlags } from '@/lib/exercise';

/** One planned set in a scheme. Same shape as a routine's draft set. */
export interface SchemeSet {
  type: SetType;
  rep_min: number | null;
  rep_max: number | null;
  to_failure: boolean;
  /** Reps to leave in the tank: 2 reads "stop with 1–2 left". */
  rir?: number | null;
  rest_after_s: number | null;
  /** Planned time for a timed exercise in a routine; schemes themselves never have one. */
  target_duration_s?: number | null;
}

/** Structured "should I use this?" text for a built-in. */
export interface SchemeGuide {
  summary: string;
  bestFor: string;
  howItFeels: string;
  tradeOffs: string;
  caution: string;
}

export interface Scheme {
  id: string;
  name: string;
  builtin: boolean;
  sets: SchemeSet[];
  /** Built-ins only. */
  guide?: SchemeGuide;
  /** The user's own note on a custom scheme, shown where a built-in's guide text would be. */
  note?: string | null;
  /** A built-in whose sets the user changed (Reset to default undoes it). */
  edited?: boolean;
}

export const SCHEME_IDS = {
  straight: 'builtin:straight',
  heavy: 'builtin:heavy',
  pump: 'builtin:pump',
  restPause: 'builtin:rest-pause',
  drop: 'builtin:drop',
  myo: 'builtin:myo',
} as const;

const work = (rep_min: number | null, rep_max: number | null, rest: number, extra: Partial<SchemeSet> = {}): SchemeSet => ({
  type: 'working',
  rep_min,
  rep_max,
  to_failure: false,
  rir: null,
  rest_after_s: rest,
  ...extra,
});
const times = (n: number, s: SchemeSet) => Array.from({ length: n }, () => ({ ...s }));

export const BUILTIN_SCHEMES: Scheme[] = [
  {
    id: SCHEME_IDS.straight,
    name: 'Straight sets',
    builtin: true,
    sets: times(3, work(8, 12, 120, { rir: 2 })),
    guide: {
      summary: '3 sets of 8–12, stopping 1–2 reps short of failure.',
      bestFor: 'Beginners, most exercises, and learning form.',
      howItFeels: 'Hard but repeatable',
      tradeOffs: 'Takes longer than the intensity schemes for the same amount of growth stimulus.',
      caution: 'None: this is the safe default for any exercise.',
    },
  },
  {
    id: SCHEME_IDS.heavy,
    name: 'Heavy compound',
    builtin: true,
    sets: times(4, work(5, 8, 180, { rir: 2 })),
    guide: {
      summary: '4 sets of 5–8 with long rests, stopping 1–2 reps short of failure.',
      bestFor: 'Big lifts: squats, presses, rows, deadlifts. Building strength.',
      howItFeels: 'Heavy, with full recovery between sets',
      tradeOffs: 'Slow: about 3 minutes of rest per set. Harder on joints than lighter work.',
      caution: 'Use safety pins or a spotter on squats and bench. Keep form tight before adding weight.',
    },
  },
  {
    id: SCHEME_IDS.pump,
    name: 'Pump / isolation',
    builtin: true,
    sets: times(3, work(12, 15, 60)),
    guide: {
      summary: '3 sets of 12–15 with short rests.',
      bestFor: 'Small muscles (arms, side delts, calves) and finishing a session.',
      howItFeels: 'Burning, but light on the joints',
      tradeOffs: 'Short rests mean fewer reps per set later on. Not for strength.',
      caution: "Avoid on heavy compound lifts: form slips when you're out of breath.",
    },
  },
  {
    id: SCHEME_IDS.restPause,
    name: '2 + rest-pause',
    builtin: true,
    sets: [
      work(null, null, 120, { to_failure: true }),
      work(null, null, 30, { to_failure: true }),
      { type: 'rest_pause', rep_min: null, rep_max: null, to_failure: true, rir: null, rest_after_s: 120 },
    ],
    guide: {
      summary: 'Two sets to failure, then one rest-pause set to failure after 30 seconds.',
      bestFor: 'Machines, cables and isolation moves when you are short on time.',
      howItFeels: 'Very hard, high fatigue',
      tradeOffs: 'Less total work than straight sets; hard to recover from on big lifts.',
      caution: 'Avoid on heavy squats and deadlifts without safeties. Wait until form is consistent, about 4–8 weeks in.',
    },
  },
  {
    id: SCHEME_IDS.drop,
    name: 'Straight + drop set',
    builtin: true,
    sets: [
      work(8, 12, 120, { rir: 2 }),
      work(8, 12, 120, { rir: 2 }),
      work(8, 12, 0, { to_failure: true }),
      { type: 'drop', rep_min: null, rep_max: null, to_failure: true, rir: null, rest_after_s: 120 },
    ],
    guide: {
      summary: '2 sets of 8–12, a third to failure, then drop the weight about 20–25% and go again with no rest.',
      bestFor: 'Isolation moves on machines, cables or dumbbells, where changing weight is quick.',
      howItFeels: 'Hard, with a big burn at the end',
      tradeOffs: 'More fatigue for a little extra work. Needs a quick weight change.',
      caution: 'Not for barbell lifts: stripping plates takes too long and the last set is to failure.',
    },
  },
  {
    id: SCHEME_IDS.myo,
    name: 'Myo-reps',
    builtin: true,
    sets: [
      work(12, 20, 15, { rir: 2 }),
      ...times(4, { type: 'rest_pause', rep_min: 3, rep_max: 5, to_failure: false, rir: null, rest_after_s: 15 }),
      { type: 'rest_pause', rep_min: 3, rep_max: 5, to_failure: false, rir: null, rest_after_s: 120 },
    ],
    guide: {
      summary: 'One set of 12–20 (1–2 left), then up to 5 mini-sets of 3–5 reps on about 15 seconds rest.',
      bestFor: 'Isolation moves and machines when you want a lot of work in a few minutes.',
      howItFeels: 'Very hard, high fatigue',
      tradeOffs: 'A strict format to follow. Not for heavy lifts or building strength.',
      caution: 'Stop the mini-sets when you can no longer get 3 reps. Avoid on squats and deadlifts.',
    },
  },
];

export const DEFAULT_COMPOUND_SCHEME = SCHEME_IDS.heavy;
export const DEFAULT_ISOLATION_SCHEME = SCHEME_IDS.straight;

export function builtinScheme(id: string | null | undefined): Scheme | undefined {
  return BUILTIN_SCHEMES.find((s) => s.id === id);
}

/** Scheme sets → the planned sets a workout stores. */
export function expandScheme(sets: readonly SchemeSet[]): PlannedSet[] {
  return sets.map((s) => ({
    type: s.type,
    target_rep_min: s.rep_min,
    target_rep_max: s.rep_max,
    target_to_failure: s.to_failure,
    target_rir: s.rir ?? null,
    rest_after_s: s.rest_after_s,
  }));
}

export interface SchemeDefaults {
  compoundSchemeId: string;
  isolationSchemeId: string;
}

/**
 * The scheme for an exercise: its own "always use" scheme, else the Profile default for
 * compounds or isolations, else Straight sets. `all` holds the built-ins and custom schemes; an
 * id that no longer exists (a deleted custom scheme) falls through to the next choice.
 */
export function resolveScheme(
  ex: Pick<ExerciseFlags, 'is_compound' | 'compound_override'> & { default_scheme_id: string | null },
  defaults: SchemeDefaults,
  all: readonly Scheme[],
): Scheme {
  const find = (id: string | null | undefined) => (id ? all.find((s) => s.id === id) : undefined);
  return (
    find(ex.default_scheme_id) ??
    find(isCompound(ex) ? defaults.compoundSchemeId : defaults.isolationSchemeId) ??
    builtinScheme(SCHEME_IDS.straight)!
  );
}

/** Seconds of work assumed per set for time estimates. */
const SET_SECONDS = 40;

/** Approximate minutes an exercise takes with these sets (work, or its target time, plus the rests). */
export function timeCostMinutes(sets: readonly Pick<SchemeSet, 'rest_after_s' | 'target_duration_s'>[]): number {
  const s = sets.reduce((sum, x) => sum + (x.target_duration_s ?? SET_SECONDS) + (x.rest_after_s ?? 0), 0);
  return Math.max(1, Math.round(s / 60));
}

/** A timed exercise's plan: "3 × 1:00" when every set has the same target, else "3 sets". */
export function describeTimed(sets: readonly Pick<SchemeSet, 'target_duration_s'>[]): string {
  const target = sets[0]?.target_duration_s;
  if (target != null && sets.every((s) => s.target_duration_s === target)) return `${sets.length} × ${formatDuration(target)}`;
  return `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
}

/** "3 × 8–12", "2 × F + RP", "1 × 12–20 + 5 mini-sets". */
export function describeSets(sets: readonly SchemeSet[]): string {
  const parts: string[] = [];
  for (const s of sets) {
    const label =
      s.type === 'drop'
        ? 'drop'
        : s.type === 'rest_pause'
          ? s.to_failure
            ? 'RP'
            : 'mini'
          : s.type === 'warmup'
            ? 'warm-up'
            : s.to_failure
              ? 'F'
              : range(s) || 'set';
    const last = parts[parts.length - 1];
    const m = last?.match(/^(\d+) × (.+)$/);
    if (m && m[2] === label) parts[parts.length - 1] = `${Number(m[1]) + 1} × ${label}`;
    else parts.push(`1 × ${label}`);
  }
  return parts.join(' + ');
}

function range(s: Pick<SchemeSet, 'rep_min' | 'rep_max'>): string {
  const { rep_min: a, rep_max: b } = s;
  if (a != null && b != null) return a === b ? String(a) : `${a}–${b}`;
  return a != null ? `${a}+` : b != null ? `≤${b}` : '';
}

/* ───────── Guided mode ───────── */

export interface GuidedSet {
  type: SetType;
  target_rep_min: number | null;
  target_rep_max: number | null;
  target_to_failure: number | boolean;
  target_rir: number | null;
  completed: number | boolean;
  /** Planned time on a timed exercise. */
  target_duration_s?: number | null;
}

/** How a timed exercise (no reps) is coached: carries are held until the grip goes, anything else until form slips. */
export type TimedKind = 'grip' | 'form';

/** null for exercises logged in reps; carries are told apart by slug ("farmers-carry", "sandbag-carry"). */
export function timedKind(ex: { log_type: LogType; slug?: string | null }): TimedKind | null {
  if (ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps') return null;
  return ex.slug?.endsWith('-carry') ? 'grip' : 'form';
}

/** The coaching line for a timed exercise: a target time, or "until" something, never reps or RIR. */
function timedLine(sets: readonly GuidedSet[], i: number, kind: TimedKind): string {
  const s = sets[i];
  if (s.type === 'warmup') return 'Warm-up: go easy to groove the movement. Don\'t tire yourself.';
  if (s.type === 'drop') return 'Drop set: lighten the load about 20–25% and go straight away.';
  if (s.type === 'rest_pause') return 'Rest-pause: same load, short rest, go again.';
  const workSets = sets.filter((x) => x.type === 'working');
  const n = workSets.indexOf(s) + 1;
  const of = workSets.length > 1 ? `Set ${n} of ${workSets.length}` : 'Set 1';
  if (s.target_duration_s) return `${of}: aim for ${formatDuration(s.target_duration_s)}.`;
  return `${of}: go until ${kind === 'grip' ? 'your grip is about to give' : 'your form slips'}.`;
}

/** "stop with 1–2 left" for rir 2; "stop with 1 left" for rir 1. */
export function rirText(rir: number | null | undefined): string | null {
  if (rir == null || rir < 0) return null;
  if (rir === 0) return 'go to failure';
  if (rir === 1) return 'stop with 1 left';
  return `stop with ${rir - 1}–${rir} left`;
}

/** What's coming after the warm-ups, so a failure set isn't a surprise; '' when none goes to failure. */
function failurePlan(sets: readonly GuidedSet[]): string {
  const work = sets.filter((x) => x.type === 'working' && !x.completed);
  const failing = work.filter((x) => x.target_to_failure).length;
  if (!failing) return '';
  if (work.length === 1) return ' Then 1 working set to failure.';
  const atEnd = work.slice(-failing).every((x) => x.target_to_failure);
  const which =
    failing === work.length ? 'all' : atEnd ? (failing === 1 ? 'the last' : `the last ${failing}`) : `${failing} of them`;
  return ` Then ${work.length} working sets, ${which} to failure.`;
}

/**
 * The coaching line above the next set to do, or null when every set is ticked. Reads only the
 * sets themselves, so it works the same for schemes, routines and hand-built plans.
 */
export function guidedLine(sets: readonly GuidedSet[], window?: FailureWindow | null, timed?: TimedKind | null): string | null {
  const i = sets.findIndex((s) => !s.completed);
  if (i < 0) return null;
  if (timed) return timedLine(sets, i, timed);
  const s = sets[i];
  const r = range({ rep_min: s.target_rep_min, rep_max: s.target_rep_max });
  if (s.type === 'warmup') {
    return `Warm-up${r ? ` × ${r}` : ''}: easy reps to groove the movement. Don't tire yourself.${failurePlan(sets)}`;
  }
  if (s.type === 'drop') return 'Drop set: take off about 20–25% and go to failure straight away.';
  if (s.type === 'rest_pause') {
    if (!s.target_to_failure) {
      const n = sets.slice(0, i + 1).filter((x) => x.type === 'rest_pause').length;
      return `Mini-set ${n}: ${r || '3–5'} reps, same weight. Stop the sequence if you can't get ${s.target_rep_min ?? 3}.`;
    }
    return 'Rest-pause: same weight, go to failure. Fewer reps is expected.';
  }
  const workSets = sets.filter((x) => x.type === 'working');
  const n = workSets.indexOf(s) + 1;
  const of = workSets.length > 1 ? `Set ${n} of ${workSets.length}` : 'Set 1';
  if (s.target_to_failure) {
    const aim = window ? ` Aim for ${window.min}–${window.max} reps.` : '';
    const earlier = sets.slice(0, i).some((x) => x.type === 'working' && x.target_to_failure);
    return earlier
      ? `${of}: same weight, go to failure. Fewer reps is expected.`
      : `${of}: go to failure.${aim}`;
  }
  const rir = rirText(s.target_rir);
  if (!r) return rir ? `${of}: ${rir}.` : `${of}.`;
  return `${of}: aim for ${r} reps${rir ? `, ${rir}` : ''}.`;
}

/* ───────── Failure windows ───────── */

export interface FailureWindow {
  min: number;
  max: number;
}

/** Isolation moves for these muscles use the higher-rep window. */
const SMALL_MUSCLES = new Set(['biceps', 'triceps', 'forearms', 'calves', 'abs', 'obliques', 'rear_delts', 'shoulders']);

/**
 * Where a set taken to failure should land: compounds 5–10, isolations 8–15, small-muscle or
 * one-side isolations 10–20. Above it the weight is too light; below it, too heavy.
 */
export function failureWindow(
  ex: Pick<ExerciseFlags, 'is_compound' | 'compound_override' | 'is_unilateral' | 'unilateral_override'> & { primary_muscle: string },
): FailureWindow {
  if (isCompound(ex)) return { min: 5, max: 10 };
  if (isUnilateral(ex) || SMALL_MUSCLES.has(ex.primary_muscle)) return { min: 10, max: 20 };
  return { min: 8, max: 15 };
}

/** Lifts where going to failure needs a spotter or safety pins. */
export const FAILURE_CAUTION_SLUGS = new Set<string>([
  'back-squat', 'front-squat', 'smith-squat', 'deadlift', 'sumo-deadlift', 'trap-bar-deadlift', 'romanian-deadlift',
  'rack-pull', 'good-morning', 'barbell-bench-press', 'incline-barbell-bench-press', 'decline-bench-press',
  'close-grip-bench-press', 'smith-bench-press', 'overhead-press', 'smith-incline-press', 'smith-overhead-press',
  'smith-romanian-deadlift',
]);

/* ───────── Choosing ───────── */

export interface GuideStep {
  when: string;
  use: string;
}

/** The plain decision path on the "Which should I use?" screen. */
export const DECISION_PATH: GuideStep[] = [
  { when: 'New to lifting (first 1–2 months)', use: 'Straight sets on everything. Learn the movements first.' },
  { when: 'Big compound lifts (squat, bench, rows, presses)', use: 'Heavy compound.' },
  { when: 'Small muscles, or short on time', use: 'Pump, 2 + rest-pause, Myo-reps or a drop set as the last exercise for that muscle.' },
  { when: 'Not sure', use: 'Straight sets. It is never the wrong choice.' },
];

export const REST_PAUSE_VS_MYO =
  'Rest-pause: one or two extra efforts to failure after a short rest. Myo-reps: a stricter version with a ' +
  'higher-rep first set and several small 3–5 rep mini-sets, each after a few breaths. In both, you keep the ' +
  'same weight and fewer reps on the extra sets is normal.';

export const SCHEME_DISCLAIMER = 'General training guidance, not medical advice.';
