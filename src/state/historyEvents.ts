/** Tells screens and caches built from past workouts to reload after one is edited or deleted. */
const listeners = new Set<() => void>();

export const historyEvents = {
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
