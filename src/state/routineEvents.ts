/** Tells screens showing routines to reload after a change made elsewhere (e.g. on finish). */
const listeners = new Set<() => void>();

export const routineEvents = {
  emit() {
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
