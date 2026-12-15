/** Tells Progress and the photo screens to reload after photos changed behind their back (an undo, an import). */
const listeners = new Set<() => void>();

export const photoEvents = {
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
