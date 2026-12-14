/**
 * Hands the exercise picker's selection back to a draft editor: the routine builder
 * (?for=routine) or a past workout's edit screen (?for=edit). The picker calls set() before
 * closing; the editor calls take() with its own target when it regains focus. take() empties
 * it, so a selection is used once and never by the wrong screen. `replace` is the editor's key
 * for the exercise being swapped (picker opened with &replace=<key>); absent when adding.
 */
export type PickerTarget = 'routine' | 'edit';

export interface PickerSelection {
  ids: string[];
  replace?: string;
}

let pending: (PickerSelection & { target: PickerTarget }) | null = null;

export const pickerResult = {
  set(target: PickerTarget, ids: string[], replace?: string) {
    pending = { target, ids, replace };
  },
  take(target: PickerTarget): PickerSelection | null {
    if (pending?.target !== target) return null;
    const { ids, replace } = pending;
    pending = null;
    return { ids, replace };
  },
};
