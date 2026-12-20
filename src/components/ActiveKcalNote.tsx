import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Row, T } from '@/components/ui';
import { ACTIVE_KCAL_SHORT, ACTIVE_KCAL_WHY } from '@/health/copy';
import { space, useTheme } from '@/theme';

/** The disclaimer that goes wherever active calories show, with the reasons behind "Why?". */
export function ActiveKcalNote() {
  const { c } = useTheme();
  const [showWhy, setShowWhy] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={showWhy ? 'Hide why active calories are not counted' : 'Why active calories are not counted'}
        accessibilityState={{ expanded: showWhy }}
        onPress={() => setShowWhy((v) => !v)}
        hitSlop={8}
      >
        <Row gap={space.xs}>
          <T variant="caption" muted>
            * {ACTIVE_KCAL_SHORT}
          </T>
          <T variant="caption" color={c.accentInk} weight="600">
            {showWhy ? 'Hide' : 'Why?'}
          </T>
          <Icon name={showWhy ? 'up' : 'down'} size={14} color={c.accentInk} />
        </Row>
      </Pressable>
      {showWhy
        ? ACTIVE_KCAL_WHY.map((line) => (
            <T key={line} variant="caption" muted>
              {line}
            </T>
          ))
        : null}
    </View>
  );
}
