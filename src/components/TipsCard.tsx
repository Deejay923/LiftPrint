import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Row, T } from '@/components/ui';
import type { Tip, TipRule } from '@/lib/tips';
import { space } from '@/theme';

/** Today's tips (plan G1/G4): up to 2, each with Dismiss (for today) and "Don't show tips like this". */
export function TipsCard({
  tips,
  onDismiss,
  onTurnOff,
}: {
  tips: readonly Tip[];
  onDismiss: (id: string) => void;
  onTurnOff: (rule: TipRule) => void;
}) {
  if (tips.length === 0) return null;
  return (
    <Card testID="tips-card">
      <T variant="small" muted weight="600">
        TIPS
      </T>
      {tips.map((tip) => (
        <View key={tip.id} style={{ gap: space.sm }} testID={`tip-${tip.rule}`}>
          <T>{tip.text}</T>
          <Row gap={space.sm} style={{ flexWrap: 'wrap' }}>
            {tip.action ? (
              <Button
                title={tip.action.label}
                variant="secondary"
                onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: tip.action!.exerciseId } })}
                testID={`tip-action-${tip.rule}`}
              />
            ) : null}
            <Button title="Dismiss" variant="ghost" onPress={() => onDismiss(tip.id)} testID={`tip-dismiss-${tip.rule}`} />
            <Button
              title="Don't show tips like this"
              variant="ghost"
              onPress={() => onTurnOff(tip.rule)}
              testID={`tip-off-${tip.rule}`}
            />
          </Row>
        </View>
      ))}
    </Card>
  );
}
