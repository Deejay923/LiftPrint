import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ActionSheet } from '@/components/Sheet';
import { T } from '@/components/ui';
import { equipmentChoice } from '@/data/exercises';
import { radius, space, useTheme } from '@/theme';

/**
 * "Barbell ▾" under an exercise name: the same movement on other equipment, one tap away.
 * Renders nothing for exercises with no alternatives (custom ones, one-offs).
 */
export function EquipmentChip({ exerciseId, onChange }: { exerciseId: string; onChange: (exerciseId: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const choice = equipmentChoice(exerciseId);
  if (!choice) return null;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Equipment: ${choice.current}. Change equipment`}
        testID="equipment-chip"
        hitSlop={6}
        style={[styles.chip, { backgroundColor: c.surfaceAlt }]}
      >
        <T variant="small" weight="600" color={c.accentInk}>
          {choice.current} ▾
        </T>
      </Pressable>
      <ActionSheet
        visible={open}
        title={`${choice.movement}: equipment`}
        options={choice.options.map((o) => ({
          label: o.label,
          selected: o.exerciseId === exerciseId,
          onPress: () => {
            if (o.exerciseId !== exerciseId) onChange(o.exerciseId);
          },
        }))}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3, marginTop: 2 },
});
