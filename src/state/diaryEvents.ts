/** Tells the Food and Today screens to reload after the diary changed behind their back (an undo). */
const listeners = new Set<() => void>();

export const diaryEvents = {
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
