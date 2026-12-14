/** Tells the Today and Weight history screens to reload after weigh-ins changed behind their back (an undo). */
const listeners = new Set<() => void>();

export const weightEvents = {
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
