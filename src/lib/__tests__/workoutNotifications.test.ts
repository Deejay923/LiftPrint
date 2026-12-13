import { ongoingContent } from '../workoutNotifications';

const at = (h: number, m: number) => new Date(2026, 11, 13, h, m);

describe('ongoingContent', () => {
  const base = { name: 'Push', startedAt: at(9, 15).toISOString(), setsDone: 0, restUntil: null };

  it('counts the workout clock up from the start', () => {
    expect(ongoingContent(base, at(9, 20))).toEqual({
      title: 'Push',
      text: '0 sets done',
      whenMs: at(9, 15).getTime(),
      countDown: false,
    });
    expect(ongoingContent({ ...base, setsDone: 1 }, at(9, 20)).text).toBe('1 set done');
  });

  it('counts down to the end of the rest', () => {
    expect(ongoingContent({ ...base, setsDone: 4, restUntil: at(9, 42).toISOString() }, at(9, 40))).toEqual({
      title: 'Resting · Push',
      text: 'Next set at 9:42 AM · 4 sets done',
      whenMs: at(9, 42).getTime(),
      countDown: true,
    });
  });

  it('goes back to the workout clock once the rest is over', () => {
    const c = ongoingContent({ ...base, setsDone: 4, restUntil: at(9, 42).toISOString() }, at(9, 43));
    expect(c.countDown).toBe(false);
    expect(c.title).toBe('Push');
  });
});
