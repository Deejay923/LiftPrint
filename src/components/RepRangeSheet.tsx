import { RepRangePicker } from '@/components/RepRangePicker';
import { BottomSheet } from '@/components/Sheet';
import { Button, T } from '@/components/ui';
import { space } from '@/theme';

/**
 * Bottom sheet around RepRangePicker, for one exercise. Used by the routine builder and the
 * active workout (where it changes only the sets not yet ticked).
 */
export function RepRangeSheet({
  visible,
  title,
  note,
  min,
  max,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  note?: string;
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      closeLabel="Close rep range"
      testID="rep-range-sheet"
      avoidKeyboard
      bottomPad={space.lg}
      style={{ padding: space.lg, gap: space.md }}
    >
      {/* Mounted only while open, so the picker starts from the current range each time. */}
      {visible ? (
        <>
          <T variant="title">{title}</T>
          {note ? (
            <T variant="small" muted>
              {note}
            </T>
          ) : null}
          <RepRangePicker min={min} max={max} onChange={onChange} />
          <Button title="Done" onPress={onClose} testID="rep-range-done" />
        </>
      ) : null}
    </BottomSheet>
  );
}
