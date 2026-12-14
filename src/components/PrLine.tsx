import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { radius, space, useTheme } from '@/theme';

/**
 * A record under a set row: a soft orange pill with normal text. Not orange text: in light mode
 * highlightInk is the same colour as `warning`, and the failure-window warning can sit right
 * below, so good and bad news would look alike.
 */
export function PrLine({ text, indent = 0 }: { text: string; indent?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingLeft: indent, alignItems: 'flex-start' }}>
      <View style={[styles.pill, { backgroundColor: c.highlightSoft }]}>
        <T variant="caption" weight="700" color={c.text} testID="set-pr">
          🏆 {text}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 2, marginVertical: 2 },
});
