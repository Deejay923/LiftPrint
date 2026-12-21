import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { T } from '@/components/ui';
import { WayChooser } from '@/components/WayChooser';
import { seedExerciseId, wayOf } from '@/data/exercises';
import { valuesOf } from '@/lib/wayChooser';
import { radius, space, useTheme } from '@/theme';

/**
 * "Cable · One arm ▾" under an exercise name: the same movement done another way, one sheet away.
 * Renders nothing for exercises outside a movement (custom ones, one-offs) or in a one-way movement.
 */
export function WayChip({ exerciseId, onChange }: { exerciseId: string; onChange: (exerciseId: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const found = wayOf(exerciseId);
  if (!found || found.movement.options.length < 2) return null;
  const { movement, way } = found;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${movement.name}: ${way.label}. Change how you do it`}
        testID="way-chip"
        hitSlop={6}
        style={[styles.chip, { backgroundColor: c.surfaceAlt }]}
      >
        <T variant="small" weight="600" color={c.accentInk}>
          {way.label} ▾
        </T>
      </Pressable>
      <WayChooser
        visible={open}
        wayIds={movement.options.map((o) => seedExerciseId(o.slug))}
        preset={valuesOf(movement, way)}
        actionLabel="Switch"
        onChoose={(id) => {
          if (id !== exerciseId) onChange(id);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3, marginTop: 2 },
});
