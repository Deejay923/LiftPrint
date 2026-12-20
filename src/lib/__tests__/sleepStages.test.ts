import { readingsDuring, sleepNight } from '../sleepStages';

const at = (h: number, m = 0) => new Date(2026, 11, 10, h, m).toISOString();
const prev = (h: number) => new Date(2026, 11, 9, h).toISOString();

describe('sleepNight', () => {
  it('takes the sessions that end on the date and totals each stage', () => {
    const n = sleepNight(
      [
        {
          startTime: prev(23),
          endTime: at(7),
          stages: [
            { startTime: prev(23), endTime: at(1), stage: 4 },
            { startTime: at(1), endTime: at(3), stage: 5 },
            { startTime: at(3), endTime: at(4), stage: 6 },
            { startTime: at(4), endTime: at(4, 30), stage: 1 },
          ],
        },
        { startTime: prev(13), endTime: prev(14) },
      ],
      '2026-12-10',
    )!;
    expect(n.staged).toBe(true);
    expect(n.minutes).toEqual({ light: 120, deep: 120, rem: 60, awake: 30 });
    expect(n.end - n.start).toBe(8 * 3_600_000);
  });

  it('is null when nobody woke that day, and unstaged when the app wrote no stages', () => {
    expect(sleepNight([], '2026-12-10')).toBeNull();
    const n = sleepNight([{ startTime: prev(23), endTime: at(7) }], '2026-12-10')!;
    expect(n.staged).toBe(false);
  });
});

it('keeps oxygen readings inside the night', () => {
  const night = { start: Date.parse(prev(23)), end: Date.parse(at(7)) };
  expect(readingsDuring(night, [{ time: at(3) }, { time: at(12) }])).toEqual([{ time: at(3) }]);
});
