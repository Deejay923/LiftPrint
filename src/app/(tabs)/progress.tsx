import { Card, EmptyState, Screen, T } from '@/components/ui';

export default function Progress() {
  return (
    <Screen>
      <T variant="heading">Progress</T>
      <Card>
        <EmptyState title="Charts coming soon" message="Stage 7 adds body weight, training volume and calorie trends." />
      </Card>
    </Screen>
  );
}
