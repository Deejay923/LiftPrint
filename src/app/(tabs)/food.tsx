import { Card, EmptyState, Screen, T } from '@/components/ui';

export default function Food() {
  return (
    <Screen>
      <T variant="heading">Food</T>
      <Card>
        <EmptyState title="Food diary coming soon" message="Stages 5–6 add meals, food search and barcode scanning." />
      </Card>
    </Screen>
  );
}
