import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { Card, EmptyState, Screen, T } from '@/components/ui';

export default function Workout() {
  const db = useSQLiteContext();
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE archived = 0').then((r) =>
      setCount(r?.n ?? 0),
    );
  }, [db]);

  return (
    <Screen>
      <T variant="heading">Workout</T>
      <Card>
        <EmptyState
          title="Workout logging is next"
          message={`Stage 2 adds live workouts. The exercise library is ready${count != null ? ` (${count} exercises)` : ''}.`}
        />
      </Card>
    </Screen>
  );
}
