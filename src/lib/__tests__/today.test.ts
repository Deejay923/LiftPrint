import { nextWorkoutSuggestion, type DoneWorkoutLite, type RoutineLite } from '../today';

const r = (id: string, folder: string | null, position: number): RoutineLite => ({
  id, name: id.toUpperCase(), folder, position, created_at: `2026-01-0${position + 1}`,
});
const done = (routine_id: string | null, day: number): DoneWorkoutLite => ({
  routine_id, started_at: `2026-12-${String(day).padStart(2, '0')}T10:00:00Z`,
});
const ids = (s: ReturnType<typeof nextWorkoutSuggestion>) => ('routines' in s ? s.routines.map((x) => x.id) : []);

describe('nextWorkoutSuggestion', () => {
  it('suggests nothing without routines', () => {
    expect(nextWorkoutSuggestion([], [done(null, 1)]).kind).toBe('none');
  });

  it('follows the program: the routine after the last one done, by position', () => {
    const routines = [r('push', 'PPL', 0), r('pull', 'PPL', 1), r('legs', 'PPL', 2)];
    const s = nextWorkoutSuggestion(routines, [done('push', 10), done('pull', 12)]);
    expect(s).toMatchObject({ kind: 'program', folder: 'PPL' });
    expect(ids(s)).toEqual(['legs']);
  });

  it('wraps round to the first routine of the program', () => {
    const routines = [r('push', 'PPL', 0), r('pull', 'PPL', 1), r('legs', 'PPL', 2)];
    expect(ids(nextWorkoutSuggestion(routines, [done('legs', 12)]))).toEqual(['push']);
  });

  it('ignores a newer workout that had no routine', () => {
    const routines = [r('push', 'PPL', 0), r('pull', 'PPL', 1)];
    expect(ids(nextWorkoutSuggestion(routines, [done('push', 10), done(null, 13)]))).toEqual(['pull']);
  });

  it('ignores a workout whose routine was deleted', () => {
    const routines = [r('push', 'PPL', 0), r('pull', 'PPL', 1)];
    expect(ids(nextWorkoutSuggestion(routines, [done('push', 10), done('gone', 13)]))).toEqual(['pull']);
  });

  it('suggests the two routines done longest ago when the last one is not in a program', () => {
    const routines = [r('a', null, 0), r('b', null, 1), r('c', null, 2)];
    const s = nextWorkoutSuggestion(routines, [done('a', 10), done('b', 12), done('c', 8)]);
    expect(s.kind).toBe('rotation');
    expect(ids(s)).toEqual(['c', 'a']);
  });

  it('puts routines never done first', () => {
    const routines = [r('a', null, 0), r('b', null, 1), r('c', null, 2)];
    expect(ids(nextWorkoutSuggestion(routines, [done('a', 10)]))).toEqual(['b', 'c']);
  });

  it('rotates through the routines of a single one', () => {
    expect(ids(nextWorkoutSuggestion([r('a', null, 0)], []))).toEqual(['a']);
  });
});
