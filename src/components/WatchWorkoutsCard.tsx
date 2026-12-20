import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActionSheet } from '@/components/Sheet';
import { Card, T } from '@/components/ui';
import { listWatchSessions, type WatchSession } from '@/db/watchSessions';
import { useHeartBuckets } from '@/hooks/useHeartBuckets';
import { formatClockTime } from '@/lib/dates';
import { hrStats } from '@/lib/hrWindows';
import { countVerdict, exclusionKey, exclusionLabel, minutesOf, overlapsWorkout, sessionName, MIN_SCORE_MINUTES } from '@/lib/watchSessions';
import { useSettings } from '@/state/SettingsContext';
import { weightEvents } from '@/state/events';
import { space } from '@/theme';

interface DoneWorkout {
  id: string;
  name: string;
  started_at: string;
  ended_at: string | null;
}

/**
 * The day's workouts: ones done in this app and ones a watch logged in Health Connect. A watch
 * session that is the same effort as a LiftPrint workout shows as that workout, not twice.
 */
export function WatchWorkoutsCard({ date, heartRate, updatedAt }: { date: string; heartRate: boolean; updatedAt: Date | null }) {
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const [sessions, setSessions] = useState<WatchSession[]>([]);
  const [workouts, setWorkouts] = useState<DoneWorkout[]>([]);
  const [menu, setMenu] = useState<WatchSession | null>(null);

  const load = useCallback(async () => {
    void updatedAt; // a finished sync can bring new sessions: reload
    const [s, w] = await Promise.all([
      listWatchSessions(db, date, date),
      db.getAllAsync<DoneWorkout>(
        `SELECT id, name, started_at, ended_at FROM workouts WHERE local_date = ? AND status = 'done' ORDER BY started_at`,
        date,
      ),
    ]);
    setSessions(s);
    setWorkouts(w);
  }, [db, date, updatedAt]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => weightEvents.subscribe(() => void load()), [load]);

  if (sessions.length === 0 && workouts.length === 0) return null;
  const excluded = settings.scoreExcludedSessions;

  return (
    <Card testID="health-workouts">
      <T variant="small" muted weight="600">
        WORKOUTS
      </T>
      {workouts.map((w) => {
        const match = sessions.find((s) => overlapsWorkout(s, w));
        return (
          <WorkoutRow
            key={w.id}
            title={w.name}
            sub={`${formatClockTime(new Date(w.started_at))}${match ? ' · watch recorded it too' : ''}`}
            start={Date.parse(w.started_at)}
            end={w.ended_at ? Date.parse(w.ended_at) : null}
            heartRate={heartRate}
            onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })}
          />
        );
      })}
      {sessions
        .filter((s) => !workouts.some((w) => overlapsWorkout(s, w)))
        .map((s) => {
          const verdict = countVerdict(s, excluded);
          const note =
            verdict === 'short'
              ? `Doesn't count (under ${MIN_SCORE_MINUTES} min)`
              : verdict === 'excluded'
                ? `Doesn't count (${exclusionLabel(exclusionKey(s))} are left out)`
                : verdict === 'auto'
                  ? "Doesn't count (recorded automatically)"
                  : 'Counts toward your weekly workouts';
          return (
            <WorkoutRow
              key={s.id}
              title={sessionName(s)}
              sub={`${formatClockTime(new Date(s.start_time))} · ${minutesOf(s)} min · ${note}`}
              start={Date.parse(s.start_time)}
              end={Date.parse(s.end_time)}
              heartRate={heartRate}
              onPress={() => setMenu(s)}
              testID="watch-session"
            />
          );
        })}
      <ActionSheet
        visible={menu != null}
        title={menu ? sessionName(menu) : ''}
        options={
          menu
            ? excluded.includes(exclusionKey(menu))
              ? [{ label: `Count ${exclusionLabel(exclusionKey(menu))} again`, onPress: () => void update({ scoreExcludedSessions: excluded.filter((k) => k !== exclusionKey(menu)) }) }]
              : [{ label: `Don't count ${exclusionLabel(exclusionKey(menu))}`, onPress: () => void update({ scoreExcludedSessions: [...excluded, exclusionKey(menu)] }) }]
            : []
        }
        onClose={() => setMenu(null)}
      />
    </Card>
  );
}

function WorkoutRow({
  title,
  sub,
  start,
  end,
  heartRate,
  onPress,
  testID,
}: {
  title: string;
  sub: string;
  start: number;
  end: number | null;
  heartRate: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const buckets = useHeartBuckets(start, end, 1, heartRate);
  const stats = buckets && end ? hrStats(buckets, start, end) : null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ paddingVertical: space.xs, gap: 2 }}>
      <View>
        <T weight="600">{title} ›</T>
        <T variant="small" muted>
          {sub}
        </T>
        {stats ? (
          <T variant="small" muted>
            ♥ {stats.avg} avg · {stats.peak} peak
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}
