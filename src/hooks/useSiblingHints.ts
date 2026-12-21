import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { siblingGripIds } from '@/data/exercises';
import type { ExerciseRow } from '@/db/exercises';
import { lastSession } from '@/db/history';
import { formatLoggedSet } from '@/lib/setFormat';
import { gripPhrase } from '@/lib/siblingHint';
import { exerciseUnit, type WeightUnit } from '@/lib/units';

/**
 * "Last on wide grip: 60 kg × 8" for exercises with no history of their own, taken from the most
 * recently done sibling (same movement, other grip/handle). Text only: it is never fed into
 * previous-set numbers, guidance, progression or PRs.
 */
export function useSiblingHints(
  entries: readonly { exercise: ExerciseRow; hasOwnHistory: boolean }[],
  fallbackUnit: WeightUnit,
): Record<string, string> {
  const db = useSQLiteContext();
  const [hints, setHints] = useState<Record<string, string>>({});
  // Re-run only when the set of exercises without history changes.
  const key = entries.filter((e) => !e.hasOwnHistory).map((e) => e.exercise.id).join('|');
  useEffect(() => {
    let live = true;
    void (async () => {
      const out: Record<string, string> = {};
      for (const { exercise, hasOwnHistory } of entries) {
        if (hasOwnHistory) continue;
        let best: { id: string; startedAt: string; text: string } | null = null;
        for (const sib of siblingGripIds(exercise.id)) {
          const s = await lastSession(db, sib);
          const sets = s?.sets.filter((x) => x.type !== 'warmup') ?? [];
          if (!s || !sets.length || (best && best.startedAt >= s.startedAt)) continue;
          best = { id: sib, startedAt: s.startedAt, text: formatLoggedSet(sets[sets.length - 1], exercise, exerciseUnit(s.sets, [], fallbackUnit)) };
        }
        if (best) out[exercise.id] = `Last on ${gripPhrase(best.id)}: ${best.text}`;
      }
      if (live) setHints(out);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, key, fallbackUnit]);
  return hints;
}
