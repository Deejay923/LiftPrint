import type { SetType } from '@/db/types';

/**
 * Lines up last session's sets with this session's, warm-ups with warm-ups and working sets
 * (everything else) with working sets. Index alone goes wrong as soon as last time had a
 * warm-up: the first working set would show, and pre-fill, the warm-up weight.
 * Past the end of last time's sets of a kind, the last one of that kind repeats.
 */
export function alignPrevious<P extends { type: SetType }>(current: { type: SetType }[], previous: P[]): (P | undefined)[] {
  const warmups = previous.filter((p) => p.type === 'warmup');
  const work = previous.filter((p) => p.type !== 'warmup');
  let w = 0;
  let k = 0;
  return current.map((s) => {
    const pool = s.type === 'warmup' ? warmups : work;
    const i = s.type === 'warmup' ? w++ : k++;
    return pool[i] ?? pool[pool.length - 1];
  });
}
