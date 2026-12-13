/**
 * Hands the exercise picker's selection back to the routine builder. The picker (opened with
 * ?for=routine) calls set() before closing; the builder calls take() when it regains focus.
 * take() empties it, so a selection is used once. `replace` is the builder's key for the
 * exercise being swapped (picker opened with &replace=<key>); absent when adding.
 */
export interface PickerSelection {
  ids: string[];
  replace?: string;
}

let pending: PickerSelection | null = null;

export const pickerResult = {
  set(ids: string[], replace?: string) {
    pending = { ids, replace };
  },
  take(): PickerSelection | null {
    const sel = pending;
    pending = null;
    return sel;
  },
};
