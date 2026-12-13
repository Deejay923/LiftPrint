/**
 * Hands the exercise picker's selection back to the routine builder. The picker (opened with
 * ?for=routine) calls set() before closing; the builder calls take() when it regains focus.
 * take() empties it, so a selection is used once.
 */
let pending: string[] | null = null;

export const pickerResult = {
  set(ids: string[]) {
    pending = ids;
  },
  take(): string[] | null {
    const ids = pending;
    pending = null;
    return ids;
  },
};
