/**
 * Reload signals: a screen subscribes, and code that changed data behind its back (an undo, an
 * import, a finished workout) emits. Each channel has its own listeners, so a diary change
 * doesn't reload the workout screens.
 */
export interface Events {
  emit(): void;
  /** Returns the unsubscribe function, so it can be an effect's cleanup. */
  subscribe(listener: () => void): () => void;
}

export function createEvents(): Events {
  const listeners = new Set<() => void>();
  return {
    emit() {
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The diary changed (an undo): Food, Today, Progress. */
export const diaryEvents = createEvents();
/** A past workout was edited or deleted: screens and caches built from workout history. */
export const historyEvents = createEvents();
/** Progress photos changed (an undo, an import): Progress and the photo screens. */
export const photoEvents = createEvents();
/** Routines changed elsewhere (e.g. on finish): screens showing routines. */
export const routineEvents = createEvents();
/**
 * Custom exercises joined, left or changed a movement behind the screens' backs (a backup or
 * routine import, the e2e seed): MovementsProvider reloads the movement view.
 */
export const exerciseEvents = createEvents();
/** Weigh-ins changed (an undo, a Health Connect sync): Today, Progress, Weight history. */
export const weightEvents = createEvents();
