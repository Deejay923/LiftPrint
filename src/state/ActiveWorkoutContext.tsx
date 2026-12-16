/**
 * The workout in progress. The database is the source of truth: typed values update memory at
 * once and are written after a short debounce; ticking a set, and anything that changes the
 * structure (adding, removing, reordering), writes straight away. Pending writes are flushed when
 * the app goes to the background, so killing it mid-workout loses nothing.
 */
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';

import { getExercise, updateExercisePrefs, type ExercisePrefs } from '@/db/exercises';
import { priorBests, setsOf } from '@/db/history';
import { startFromRoutine, startFromWorkout } from '@/db/routines';
import { getScheme, listSchemes } from '@/db/schemes';
import { DEFAULT_SETTINGS } from '@/db/settings';
import type { SetType } from '@/db/types';
import * as repo from '@/db/workouts';
import type { PlannedSet, SetPatch, SetRow, WorkoutFull } from '@/db/workouts';
import { carryWeight } from '@/lib/carryWeight';
import { countsAsWork, isPerSide, needsBodyweight } from '@/lib/load';
import { prsInWorkout, type Bests, type PrHit } from '@/lib/prs';
import {
  cancelRestEnd,
  ensureNotificationPermission,
  hideOngoing,
  restChannelFor,
  scheduleRestEnd,
  setUpWorkoutNotifications,
  showOngoing,
} from '@/lib/workoutNotifications';
import { expandScheme, resolveScheme } from '@/lib/schemes';
import { reexpressWeights, type WeightUnit } from '@/lib/units';
import type { WarmupStep } from '@/lib/warmup';
import { historyEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';

const WRITE_DELAY_MS = 300;

/** Plain working sets from a rep range: the fallback when there's no scheme. */
export function defaultPlan(s: { repMin: number; repMax: number; defaultRestSeconds: number }, count = 3): PlannedSet[] {
  return Array.from({ length: count }, () => ({
    type: 'working' as SetType,
    target_rep_min: s.repMin,
    target_rep_max: s.repMax,
    target_to_failure: false,
    target_rir: null,
    rest_after_s: s.defaultRestSeconds,
  }));
}

export function applySetPatch(full: WorkoutFull, setId: string, patch: Partial<SetRow>): WorkoutFull {
  return {
    ...full,
    exercises: full.exercises.map((e) =>
      e.sets.some((s) => s.id === setId)
        ? { ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }
        : e,
    ),
  };
}

interface ActiveWorkoutValue {
  /** null when no workout is in progress. */
  full: WorkoutFull | null;
  loading: boolean;
  /** Last session's completed sets, per exercise id. */
  previous: Record<string, SetRow[]>;
  /** Records broken so far in this workout, by set id (derived: unticking removes them). */
  prs: Map<string, PrHit[]>;
  /** Set when notification permission was refused: the timer then only runs in the app. */
  notificationsOff: boolean;
  /** A set waiting for the user's body weight before it can be ticked. */
  bodyweightNeeded: boolean;
  start: () => Promise<void>;
  /** Starts a workout from a routine (ActiveWorkoutExistsError if one is in progress). */
  startRoutine: (routineId: string) => Promise<void>;
  /** Starts a new workout like a past one (ActiveWorkoutExistsError if one is in progress). */
  startRepeat: (workoutId: string) => Promise<void>;
  /** New rep range for an exercise's working sets that aren't ticked yet. */
  setRepRange: (weId: string, min: number, max: number) => Promise<void>;
  addExercises: (exerciseIds: string[]) => Promise<void>;
  /** Swaps an exercise for another, keeping its unticked sets (see repo.replaceExercise). */
  replaceExercise: (weId: string, exerciseId: string) => Promise<void>;
  /** Replaces the sets not yet done with a scheme's; `always` also makes it the exercise's default. */
  changeScheme: (weId: string, schemeId: string, always: boolean) => Promise<void>;
  /** Puts warm-up sets in front of an exercise, weights in `unit`. */
  addWarmups: (weId: string, steps: WarmupStep[], unit: WeightUnit) => Promise<void>;
  patchSet: (setId: string, patch: SetPatch) => void;
  /** Logs one exercise in kg or lb (e.g. a kg-only machine), converting weights already filled in. */
  setExerciseUnit: (weId: string, unit: WeightUnit) => void;
  /** Switches an exercise between left/right reps and both sides together, converting reps already typed. */
  setPerSide: (exerciseId: string, perSide: boolean) => Promise<void>;
  toggleSet: (setId: string) => Promise<void>;
  submitBodyweight: (kg: number, input: number) => Promise<void>;
  cancelBodyweight: () => void;
  addSet: (weId: string) => Promise<void>;
  deleteSet: (setId: string) => Promise<void>;
  removeExercise: (weId: string) => Promise<void>;
  moveExercise: (weId: string, direction: -1 | 1) => Promise<void>;
  setExerciseNotes: (weId: string, notes: string) => Promise<void>;
  updatePrefs: (exerciseId: string, prefs: ExercisePrefs) => Promise<void>;
  /** patchSet for what's typed into a set row: a weight also fills untouched sets below. */
  editSet: (setId: string, patch: SetPatch) => void;
  /** Starts a rest timer by hand, at the default rest length. */
  startRest: () => Promise<void>;
  adjustRest: (deltaSeconds: number) => Promise<void>;
  skipRest: () => Promise<void>;
  rename: (name: string) => Promise<void>;
  finish: () => Promise<repo.FinishResult | null>;
  discard: () => Promise<void>;
  /** Re-reads the workout from the database, e.g. after a backup import. */
  reload: () => Promise<unknown>;
  /** Ticked sets that count as work (warm-ups excluded), the same rule History uses. */
  completedCount: () => number;
}

/** Thrown by addExercises when the workout was finished or discarded in the meantime. */
export class NoActiveWorkoutError extends Error {}

/** Reps converted for a switch between per-side and together logging; null if nothing to change. */
export function convertReps(
  set: Pick<SetRow, 'reps' | 'reps_left' | 'reps_right'>,
  perSide: boolean,
): SetPatch | null {
  if (perSide) {
    if (isPerSide(set)) return null;
    return { reps_left: set.reps, reps_right: set.reps, reps: null };
  }
  if (!isPerSide(set)) return null;
  const both = [set.reps_left, set.reps_right].filter((r): r is number => r != null);
  return { reps: both.length ? Math.max(...both) : set.reps, reps_left: null, reps_right: null };
}

const Ctx = createContext<ActiveWorkoutValue | null>(null);

export function ActiveWorkoutProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { settings } = useSettings();
  const [full, setFull] = useState<WorkoutFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [previous, setPrevious] = useState<Record<string, SetRow[]>>({});
  const [notificationsOff, setNotificationsOff] = useState(false);
  const [pendingTick, setPendingTick] = useState<string | null>(null);
  /** Bumped after a permission prompt, so the ongoing notification is posted once allowed. */
  const [permissionAsked, setPermissionAsked] = useState(0);

  const fullRef = useRef<WorkoutFull | null>(null);
  useEffect(() => {
    fullRef.current = full;
  }, [full]);
  const pending = useRef(new Map<string, SetPatch>());
  /** Sets whose tick is still being saved; a second tap meanwhile is ignored. */
  const ticking = useRef(new Set<string>());
  /**
   * Records from finished workouts, per exercise id, for judging ticks. Loaded once per exercise
   * per workout; past workouts can't change mid-workout except through an edit, which clears it.
   */
  const bestsCache = useRef<{ workoutId: string | null; byExercise: Map<string, Bests> }>({ workoutId: null, byExercise: new Map() });
  const [bests, setBests] = useState<Map<string, Bests>>(new Map());
  /** The exercise the current rest follows, so a rescheduled alert still names it. */
  const restExercise = useRef<string | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The flush running now (or the last one). */
  const flushing = useRef<Promise<void>>(Promise.resolve());

  /**
   * Writes pending edits. Flushes queue behind each other, so when this resolves everything typed
   * before the call is in the database, including writes an earlier flush was still making.
   */
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const run = flushing.current
      // A failed flush has already rejected for its own caller; it mustn't block later ones.
      .catch(() => {})
      .then(async () => {
        const writes = [...pending.current.entries()];
        pending.current.clear();
        for (const [id, patch] of writes) await repo.updateSet(db, id, patch);
      });
    flushing.current = run;
    return run;
  }, [db]);

  const loadPrevious = useCallback(
    async (f: WorkoutFull | null) => {
      if (!f) {
        setPrevious({});
        bestsCache.current = { workoutId: null, byExercise: new Map() };
        setBests(new Map());
        return;
      }
      const entries = await Promise.all(
        f.exercises.map(async (e) => [e.exercise.id, await repo.getPreviousSets(db, e.exercise.id, f.workout.id)] as const),
      );
      setPrevious(Object.fromEntries(entries));
      const cache = bestsCache.current;
      if (cache.workoutId !== f.workout.id) bestsCache.current = { workoutId: f.workout.id, byExercise: new Map() };
      const byExercise = bestsCache.current.byExercise;
      let added = false;
      for (const { exercise } of f.exercises) {
        if (byExercise.has(exercise.id)) continue;
        byExercise.set(exercise.id, await priorBests(db, exercise, f.workout.id));
        added = true;
      }
      // A newer load (another workout, or a history edit) replaced the cache meanwhile: drop this one.
      if (bestsCache.current.byExercise !== byExercise) return;
      if (added || cache.workoutId !== f.workout.id) setBests(new Map(byExercise));
    },
    [db],
  );

  const reload = useCallback(async () => {
    await flush();
    const active = await repo.getActiveWorkout(db);
    let f = active ? await repo.loadWorkout(db, active.id) : null;
    // Edits typed while this read ran aren't in the database yet: keep them on screen.
    for (const [id, patch] of pending.current) if (f) f = applySetPatch(f, id, patch);
    setFull(f);
    await loadPrevious(f);
    return f;
  }, [db, flush, loadPrevious]);

  useEffect(() => {
    let alive = true;
    setUpWorkoutNotifications().catch(() => {});
    Promise.resolve()
      .then(reload)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  // A past workout was edited or deleted: its records may have changed.
  useEffect(
    () =>
      historyEvents.subscribe(() => {
        bestsCache.current = { workoutId: null, byExercise: new Map() };
        void loadPrevious(fullRef.current);
      }),
    [loadPrevious],
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void flush();
    });
    return () => sub.remove();
  }, [flush]);

  const workoutId = full?.workout.id;

  const restChannel = restChannelFor(settings.restAlert);
  const restNotificationOn = restChannel != null;

  const begin = useCallback(
    async (create: () => Promise<unknown>) => {
      await create();
      await reload();
      // Ask on start: the "workout in progress" notification needs it from the first moment.
      if (Platform.OS === 'android' && (settings.workoutNotification || restNotificationOn)) {
        const ok = await ensureNotificationPermission().catch(() => false);
        setNotificationsOff(!ok);
        setPermissionAsked((n) => n + 1);
      }
    },
    [reload, settings.workoutNotification, restNotificationOn],
  );
  const start = useCallback(() => begin(() => repo.startWorkout(db)), [begin, db]);
  const startRoutine = useCallback(
    (routineId: string) => begin(() => startFromRoutine(db, routineId, new Date(), settings.unit)),
    [begin, db, settings.unit],
  );
  const startRepeat = useCallback(
    (workoutId: string) => begin(() => startFromWorkout(db, workoutId, new Date(), settings.unit)),
    [begin, db, settings.unit],
  );

  const prs = useMemo(() => (full ? workoutPrs(full, bests) : new Map<string, PrHit[]>()), [full, bests]);
  const bestsRef = useRef(bests);
  useEffect(() => {
    bestsRef.current = bests;
  }, [bests]);

  // Keep the ongoing notification in step with the workout. Keyed on what it shows, so
  // typing weights doesn't re-post it.
  const ongoing = full
    ? {
        name: full.workout.name,
        startedAt: full.workout.started_at,
        setsDone: full.exercises.reduce((n, e) => n + e.sets.filter(countsAsWork).length, 0),
        restUntil: full.workout.rest_until,
      }
    : null;
  const ongoingKey = ongoing ? JSON.stringify(ongoing) : null;
  const workoutNotificationOn = settings.workoutNotification;
  useEffect(() => {
    if (loading || Platform.OS !== 'android') return;
    const state = ongoingKey ? (JSON.parse(ongoingKey) as NonNullable<typeof ongoing>) : null;
    if (!state || !workoutNotificationOn) {
      hideOngoing();
      return;
    }
    showOngoing(state);
    // When the rest ends, switch from the countdown back to the workout clock. (If the app is
    // asleep then, the countdown runs past zero until the app wakes; that still reads right.)
    const left = state.restUntil ? new Date(state.restUntil).getTime() - Date.now() : 0;
    if (left <= 0) return;
    const t = setTimeout(() => showOngoing(state), left + 500);
    return () => clearTimeout(t);
  }, [ongoingKey, loading, permissionAsked, workoutNotificationOn]);

  // Changing the rest alert mid-rest: off cancels the one already scheduled; sound ↔ vibrate
  // moves it to the new channel (a scheduled notification keeps the channel it was posted to).
  useEffect(() => {
    if (!restChannel) {
      cancelRestEnd().catch(() => {});
      return;
    }
    const until = fullRef.current?.workout.rest_until;
    if (Platform.OS !== 'web' && until && new Date(until).getTime() > Date.now()) {
      scheduleRestEnd(until, restChannel, restExercise.current).catch(() => {});
    }
  }, [restChannel]);

  const addExercises = useCallback(
    async (ids: string[]) => {
      if (!workoutId) throw new NoActiveWorkoutError('This workout has ended, so nothing was added.');
      await flush();
      const schemes = await listSchemes(db);
      for (const id of ids) {
        const ex = await getExercise(db, id);
        const scheme = ex ? resolveScheme(ex, settings, schemes) : null;
        const plan = scheme ? expandScheme(scheme.sets) : defaultPlan(settings);
        await repo.addExercise(db, workoutId, id, plan, settings.unit, scheme?.id ?? null);
      }
      await reload();
    },
    [db, flush, reload, settings, workoutId],
  );

  const replaceExercise = useCallback(
    async (weId: string, exerciseId: string) => {
      if (!workoutId) throw new NoActiveWorkoutError('This workout has ended, so nothing was changed.');
      await flush();
      await repo.replaceExercise(db, weId, exerciseId, settings.unit);
      await reload();
    },
    [db, flush, reload, settings.unit, workoutId],
  );

  const changeScheme = useCallback(
    async (weId: string, schemeId: string, always: boolean) => {
      if (!workoutId) throw new NoActiveWorkoutError('This workout has ended, so nothing was changed.');
      await flush();
      const scheme = await getScheme(db, schemeId);
      if (!scheme) return;
      await repo.applyScheme(db, weId, expandScheme(scheme.sets), scheme.id, settings.unit);
      const entry = fullRef.current?.exercises.find((e) => e.we.id === weId);
      if (always && entry) await updateExercisePrefs(db, entry.exercise.id, { default_scheme_id: scheme.id });
      await reload();
    },
    [db, flush, reload, settings.unit, workoutId],
  );

  const patchSet = useCallback(
    (setId: string, patch: SetPatch) => {
      setFull((f) => (f ? applySetPatch(f, setId, patch) : f));
      pending.current.set(setId, { ...pending.current.get(setId), ...patch });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), WRITE_DELAY_MS);
    },
    [flush],
  );

  const findSet = (setId: string) => {
    for (const e of fullRef.current?.exercises ?? []) {
      const s = e.sets.find((x) => x.id === setId);
      if (s) return { entry: e, set: s };
    }
    return null;
  };

  /** A change typed into a set row: like patchSet, and a weight also fills the sets below. */
  const editSet = useCallback(
    (setId: string, patch: SetPatch) => {
      const found = findSet(setId);
      const changes = [{ id: setId, patch }, ...(found ? carryWeight(found.entry.sets, setId, patch) : [])];
      for (const change of changes) {
        // Update the ref now, so the next keystroke compares against this one.
        if (fullRef.current) fullRef.current = applySetPatch(fullRef.current, change.id, change.patch);
        patchSet(change.id, change.patch);
      }
    },
    // findSet reads a ref, so it never goes stale.
    [patchSet],
  );

  const startRest = useCallback(
    async (restUntil: string | null, exerciseName: string) => {
      if (!restUntil || !restChannel) return cancelRestEnd().catch(() => {});
      if (Platform.OS === 'web') return;
      try {
        restExercise.current = exerciseName;
        const ok = await ensureNotificationPermission();
        setNotificationsOff(!ok);
        if (ok) await scheduleRestEnd(restUntil, restChannel, exerciseName);
      } catch {
        setNotificationsOff(true);
      }
    },
    [restChannel],
  );

  const tickNow = useCallback(
    async (setId: string, bodyweightKg?: number) => {
      const found = findSet(setId);
      if (!found) return;
      const { entry, set } = found;
      const completing = !set.completed;
      if (completing && needsBodyweight(entry.exercise.load_type) && set.bodyweight_kg == null) {
        const bw = bodyweightKg ?? (await resolveBodyweight(db));
        if (bw == null) {
          setPendingTick(setId);
          return;
        }
        patchSet(setId, { bodyweight_kg: bw });
      }
      await flush();
      const now = new Date();
      const tickPatch = { completed: completing ? 1 : 0, completed_at: completing ? now.toISOString() : null };
      // Update the ref now, not after the next render, so the next tap sees this tick.
      if (fullRef.current) fullRef.current = applySetPatch(fullRef.current, setId, tickPatch);
      setFull((f) => (f ? applySetPatch(f, setId, tickPatch) : f));
      const { restUntil } = await repo.completeSet(db, setId, completing, now);
      if (completing) {
        const isPr = fullRef.current != null && workoutPrs(fullRef.current, bestsRef.current).has(setId);
        (isPr
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        ).catch(() => {});
        setFull((f) => (f ? { ...f, workout: { ...f.workout, rest_until: restUntil } } : f));
        await startRest(restUntil, entry.exercise.name);
      }
    },
    // findSet reads a ref, so it never goes stale.
    [db, flush, patchSet, startRest],
  );

  /** One tick per set at a time: a double tap must not tick twice. */
  const tick = useCallback(
    async (setId: string, bodyweightKg?: number) => {
      if (ticking.current.has(setId)) return;
      ticking.current.add(setId);
      try {
        await tickNow(setId, bodyweightKg);
      } finally {
        ticking.current.delete(setId);
      }
    },
    [tickNow],
  );

  const toggleSet = useCallback((setId: string) => tick(setId), [tick]);

  const submitBodyweight = useCallback(
    async (kg: number, input: number) => {
      await repo.saveBodyweight(db, kg, input, settings.unit);
      const id = pendingTick;
      setPendingTick(null);
      if (id) await tick(id, kg);
    },
    [db, pendingTick, settings.unit, tick],
  );

  const structural = useCallback(
    async (fn: () => Promise<unknown>) => {
      await flush();
      await fn();
      await reload();
    },
    [flush, reload],
  );

  const setRest = useCallback(
    async (restUntil: string | null) => {
      if (!workoutId) return;
      await repo.setRestUntil(db, workoutId, restUntil);
      setFull((f) => (f ? { ...f, workout: { ...f.workout, rest_until: restUntil } } : f));
      if (restUntil && !notificationsOff && restChannel) await scheduleRestEnd(restUntil, restChannel, restExercise.current).catch(() => {});
      else await cancelRestEnd().catch(() => {});
    },
    [db, notificationsOff, restChannel, workoutId],
  );

  const startRestNow = useCallback(async () => {
    if (!workoutId) return;
    // A default rest of 0 (no timer after ✓) still gets a usable timer when asked for one.
    const seconds = settings.defaultRestSeconds || DEFAULT_SETTINGS.defaultRestSeconds;
    const restUntil = new Date(Date.now() + seconds * 1000).toISOString();
    await repo.setRestUntil(db, workoutId, restUntil);
    setFull((f) => (f ? { ...f, workout: { ...f.workout, rest_until: restUntil } } : f));
    await startRest(restUntil, restExercise.current ?? fullRef.current?.workout.name ?? 'your next set');
  }, [db, settings.defaultRestSeconds, startRest, workoutId]);

  const value = useMemo<ActiveWorkoutValue>(
    () => ({
      full,
      loading,
      previous,
      prs,
      notificationsOff,
      bodyweightNeeded: pendingTick != null,
      start,
      startRoutine,
      startRepeat,
      setRepRange: (weId, min, max) => structural(() => repo.setRepRange(db, weId, min, max)),
      addExercises,
      replaceExercise,
      changeScheme,
      addWarmups: (weId, steps, unit) => structural(() => repo.addWarmups(db, weId, steps, unit)),
      patchSet,
      editSet,
      startRest: startRestNow,
      setExerciseUnit: (weId, unit) => {
        const entry = fullRef.current?.exercises.find((e) => e.we.id === weId);
        for (const set of entry?.sets ?? []) patchSet(set.id, reexpressWeights(set, unit));
      },
      setPerSide: async (exerciseId, perSide) => {
        for (const entry of fullRef.current?.exercises ?? []) {
          if (entry.exercise.id !== exerciseId) continue;
          for (const set of entry.sets) {
            const patch = convertReps(set, perSide);
            if (patch) patchSet(set.id, patch);
          }
        }
        await structural(() => updateExercisePrefs(db, exerciseId, { unilateral_override: perSide ? 1 : 0 }));
      },
      toggleSet,
      submitBodyweight,
      cancelBodyweight: () => setPendingTick(null),
      addSet: (weId) => structural(() => repo.addSet(db, weId)),
      deleteSet: (setId) => structural(() => repo.deleteSet(db, setId)),
      removeExercise: (weId) => structural(() => repo.removeExercise(db, weId)),
      moveExercise: (weId, dir) => structural(() => repo.moveExercise(db, weId, dir)),
      setExerciseNotes: (weId, notes) => structural(() => repo.setExerciseNotes(db, weId, notes)),
      updatePrefs: (exerciseId, prefs) => structural(() => updateExercisePrefs(db, exerciseId, prefs)),
      adjustRest: async (delta) => {
        const until = full?.workout.rest_until;
        if (!until) return;
        const next = new Date(new Date(until).getTime() + delta * 1000);
        await setRest(next.getTime() <= Date.now() ? null : next.toISOString());
      },
      skipRest: () => setRest(null),
      rename: (name) => structural(() => repo.renameWorkout(db, workoutId!, name)),
      finish: async () => {
        if (!workoutId) return null;
        await flush();
        const bodyweightKg = await resolveBodyweight(db);
        const result = await repo.finishWorkout(db, workoutId, new Date(), bodyweightKg);
        await cancelRestEnd().catch(() => {});
        await reload();
        return result;
      },
      discard: async () => {
        if (!workoutId) return;
        pending.current.clear();
        await repo.discardWorkout(db, workoutId);
        await cancelRestEnd().catch(() => {});
        await reload();
      },
      reload,
      completedCount: () =>
        (fullRef.current?.exercises ?? []).reduce((n, e) => n + e.sets.filter(countsAsWork).length, 0),
    }),
    [
      full,
      loading,
      previous,
      prs,
      notificationsOff,
      pendingTick,
      start,
      startRoutine,
      startRepeat,
      addExercises,
      replaceExercise,
      changeScheme,
      patchSet,
      editSet,
      startRestNow,
      toggleSet,
      submitBodyweight,
      structural,
      db,
      setRest,
      workoutId,
      flush,
      reload,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Every PR in the workout in progress, judged per exercise against finished workouts. */
function workoutPrs(full: WorkoutFull, bests: Map<string, Bests>): Map<string, PrHit[]> {
  const out = new Map<string, PrHit[]>();
  const done = new Set<string>();
  for (const { exercise } of full.exercises) {
    if (done.has(exercise.id)) continue;
    done.add(exercise.id);
    const prior = bests.get(exercise.id);
    if (!prior) continue;
    for (const [id, hits] of prsInWorkout(exercise, setsOf(full, exercise.id), prior)) out.set(id, hits);
  }
  return out;
}

/** Latest weigh-in from the app, else Health Connect's; null means ask the user. */
async function resolveBodyweight(db: Parameters<typeof repo.latestBodyweightKg>[0]): Promise<number | null> {
  const local = await repo.latestBodyweightKg(db);
  if (local != null) return local;
  if (Platform.OS !== 'android') return null;
  try {
    // Loaded lazily: the native module only exists in the Android build.
    const { readLatestWeight } = await import('@/health/healthConnect');
    return (await readLatestWeight())?.kg ?? null;
  } catch {
    return null;
  }
}

export function useActiveWorkout(): ActiveWorkoutValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useActiveWorkout must be used inside ActiveWorkoutProvider');
  return ctx;
}

