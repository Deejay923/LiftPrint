import { groupAppleSleep, SESSION_GAP_MIN, type AppleSleepSample, type AppleSleepValue } from '../appleSleep';
import { toLocalDate } from '../dates';
import { sleepByWakeDate, type SleepSessionLike } from '../health';
import { sleepNight } from '../sleepStages';

/** A local time: month is 1-based. */
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();
/** Dec 1, 2026 local, hour h (h >= 24 rolls into the next day). */
const dec1 = (h: number, mi = 0) => at(2026, 12, 1, h, mi);

const WATCH = 'com.apple.health.watch';
const PHONE = 'com.apple.health.phone';
const AUTOSLEEP = 'com.tantsissa.AutoSleep';

const s = (sourceId: string, value: AppleSleepValue, startDate: string, endDate: string): AppleSleepSample => ({
  sourceId,
  value,
  startDate,
  endDate,
});

/** Stages as [stage, start, end] for compact assertions. */
const stagesOf = (session: SleepSessionLike) => session.stages?.map((st) => [st.stage, st.startTime, st.endTime]);

describe('groupAppleSleep', () => {
  it('keeps only the Watch when Watch, iPhone and AutoSleep record the same night', () => {
    const out = groupAppleSleep([
      // Watch: 23:00-07:00 with 20 min awake = 460 min asleep, staged.
      s(WATCH, 'asleepCore', dec1(23), dec1(26)),
      s(WATCH, 'awake', dec1(26), dec1(26, 20)),
      s(WATCH, 'asleepDeep', dec1(26, 20), dec1(28)),
      s(WATCH, 'asleepREM', dec1(28), dec1(31)),
      // iPhone: in bed 23:30-06:30 = 420 min.
      s(PHONE, 'inBed', dec1(23, 30), dec1(30, 30)),
      // AutoSleep: 23:15-06:45 = 450 min.
      s(AUTOSLEEP, 'asleepUnspecified', dec1(23, 15), dec1(30, 45)),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].startTime).toBe(dec1(23));
    expect(out[0].endTime).toBe(dec1(31));
    expect(stagesOf(out[0])).toEqual([
      [4, dec1(23), dec1(26)],
      [1, dec1(26), dec1(26, 20)],
      [5, dec1(26, 20), dec1(28)],
      [6, dec1(28), dec1(31)],
    ]);
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 460 });
    const night = sleepNight(out, '2026-12-02');
    expect(night?.staged).toBe(true);
    expect(night?.minutes).toEqual({ light: 180, awake: 20, deep: 100, rem: 180 });
  });

  it('counts a night that crosses midnight on the wake date', () => {
    const out = groupAppleSleep([s(WATCH, 'asleepCore', dec1(23), dec1(31))]);
    expect(out).toHaveLength(1);
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
    expect(sleepNight(out, '2026-12-01')).toBeNull();
    const night = sleepNight(out, '2026-12-02');
    expect(night?.start).toBe(Date.parse(dec1(23)));
    expect(night?.end).toBe(Date.parse(dec1(31)));
  });

  it('keeps a nap only a second source recorded and adds it to the day', () => {
    const out = groupAppleSleep([
      s(WATCH, 'asleepCore', dec1(23), dec1(31)),
      s(PHONE, 'inBed', dec1(38), dec1(38, 45)), // Dec 2, 14:00-14:45
    ]);
    expect(out).toHaveLength(2);
    expect(out[1].stages).toBeUndefined();
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 + 45 });
    const night = sleepNight(out, '2026-12-02');
    expect(night?.start).toBe(Date.parse(dec1(23)));
    expect(night?.end).toBe(Date.parse(dec1(38, 45)));
    expect(night?.minutes).toEqual({ light: 480 });
  });

  it('counts an inBed-only iPhone night as sleep, with no stages', () => {
    const out = groupAppleSleep([s(PHONE, 'inBed', dec1(23), dec1(31))]);
    expect(out).toEqual([{ startTime: dec1(23), endTime: dec1(31) }]);
    expect(out[0]).not.toHaveProperty('stages');
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
    const night = sleepNight(out, '2026-12-02');
    expect(night?.staged).toBe(false);
    expect(night?.minutes).toEqual({});
  });

  it('marks time in bed that no stage covers as awake (leading, middle and trailing)', () => {
    const out = groupAppleSleep([
      s(WATCH, 'inBed', dec1(22), dec1(32)), // 22:00-08:00
      s(WATCH, 'asleepCore', dec1(23), dec1(26)),
      s(WATCH, 'asleepDeep', dec1(26, 30), dec1(29)),
      s(WATCH, 'asleepREM', dec1(29), dec1(31)),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].startTime).toBe(dec1(22));
    expect(out[0].endTime).toBe(dec1(32));
    expect(stagesOf(out[0])).toEqual([
      [1, dec1(22), dec1(23)],
      [4, dec1(23), dec1(26)],
      [1, dec1(26), dec1(26, 30)],
      [5, dec1(26, 30), dec1(29)],
      [6, dec1(29), dec1(31)],
      [1, dec1(31), dec1(32)],
    ]);
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 180 + 150 + 120 });
    expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ awake: 150, light: 180, deep: 150, rem: 120 });
  });

  it(`joins samples ${SESSION_GAP_MIN} min apart and splits them at ${SESSION_GAP_MIN + 1}`, () => {
    const joined = groupAppleSleep([
      s(WATCH, 'asleepCore', dec1(23), dec1(25)),
      s(WATCH, 'asleepCore', dec1(26), dec1(28)),
    ]);
    expect(joined).toHaveLength(1);
    expect(stagesOf(joined[0])).toEqual([
      [4, dec1(23), dec1(25)],
      [1, dec1(25), dec1(26)],
      [4, dec1(26), dec1(28)],
    ]);
    expect(sleepByWakeDate(joined)).toEqual({ '2026-12-02': 240 });
    expect(sleepNight(joined, '2026-12-02')?.minutes).toEqual({ light: 240, awake: 60 });

    const split = groupAppleSleep([
      s(WATCH, 'asleepCore', dec1(23), dec1(25)),
      s(WATCH, 'asleepCore', dec1(26, 1), dec1(28, 1)),
    ]);
    expect(split).toHaveLength(2);
    expect(split.every((x) => x.stages?.every((st) => st.stage === 4))).toBe(true);
    expect(sleepByWakeDate(split)).toEqual({ '2026-12-02': 240 });
    expect(sleepNight(split, '2026-12-02')?.minutes).toEqual({ light: 240 });
  });

  it('measures the gap from the latest end so far, not the previous sample', () => {
    const out = groupAppleSleep([
      s(WATCH, 'asleepCore', dec1(23), dec1(27)), // ends 03:00
      s(WATCH, 'awake', dec1(23, 30), dec1(24)), // ends 00:00, inside the first
      s(WATCH, 'asleepCore', dec1(27, 30), dec1(29)), // 30 min after 03:00
    ]);
    expect(out).toHaveLength(1);
    // 23:00-03:00 core (it beats the awake inside it), 30 min uncovered = awake, 03:30-05:00 core.
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 240 + 90 });
    expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ light: 330, awake: 30 });
  });

  it('lets asleepCore win over asleepUnspecified, and both over awake, on a same-source overlap', () => {
    const out = groupAppleSleep([
      s(AUTOSLEEP, 'asleepUnspecified', dec1(23), dec1(31)),
      s(AUTOSLEEP, 'asleepCore', dec1(25), dec1(27)),
      s(AUTOSLEEP, 'awake', dec1(26), dec1(28)),
    ]);
    expect(out).toHaveLength(1);
    expect(stagesOf(out[0])).toEqual([
      [2, dec1(23), dec1(25)],
      [4, dec1(25), dec1(27)],
      [2, dec1(27), dec1(31)],
    ]);
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
    expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ light: 480 });
  });

  it('counts an awake-only session as no sleep', () => {
    const out = groupAppleSleep([s(WATCH, 'awake', dec1(23), dec1(24))]);
    expect(out).toHaveLength(1);
    expect(stagesOf(out[0])).toEqual([[1, dec1(23), dec1(24)]]);
    expect(sleepByWakeDate(out)).toEqual({});
    expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ awake: 60 });
  });

  it('ignores input order and drops zero-length and invalid samples', () => {
    const good = [
      s(WATCH, 'asleepREM', dec1(28), dec1(31)),
      s(WATCH, 'asleepCore', dec1(23), dec1(26)),
      s(WATCH, 'asleepDeep', dec1(26), dec1(28)),
    ];
    const junk = [
      s(WATCH, 'asleepDeep', dec1(20), dec1(20)), // zero length
      s(WATCH, 'asleepDeep', dec1(21), dec1(20)), // end before start
      s(WATCH, 'asleepCore', 'garbage', dec1(20)),
      s(WATCH, 'asleepCore', dec1(20), 'garbage'),
      s(PHONE, 'inBed', dec1(10), dec1(10)),
    ];
    const expected = groupAppleSleep([...good].sort((a, b) => a.startDate.localeCompare(b.startDate)));
    const out = groupAppleSleep([junk[0], good[0], junk[2], good[1], junk[1], junk[4], good[2], junk[3]]);
    expect(out).toEqual(expected);
    expect(out).toHaveLength(1);
    expect(out[0].startTime).toBe(dec1(23));
    expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
    expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ light: 180, deep: 120, rem: 180 });
    expect(groupAppleSleep(junk)).toEqual([]);
  });

  it('measures real elapsed time across the autumn DST change', () => {
    // US fall-back is 2026-11-01 06:00Z; these instants are 9 hours apart in any zone.
    const start = '2026-11-01T03:00:00.000Z';
    const end = '2026-11-01T12:00:00.000Z';
    const out = groupAppleSleep([s(WATCH, 'inBed', start, end), s(WATCH, 'asleepCore', '2026-11-01T04:00:00.000Z', end)]);
    expect(out).toHaveLength(1);
    const wake = toLocalDate(new Date(end));
    expect(sleepByWakeDate(out)).toEqual({ [wake]: 480 });
    expect(sleepNight(out, wake)?.minutes).toEqual({ awake: 60, light: 480 });
  });

  describe('tie-breaks between overlapping sources', () => {
    it('prefers a staged source over a longer inBed-only source', () => {
      const out = groupAppleSleep([
        s(PHONE, 'inBed', dec1(22), dec1(31)), // 540 min in bed
        s(WATCH, 'asleepCore', dec1(23), dec1(30)), // 420 min real staged sleep
      ]);
      expect(out).toHaveLength(1);
      expect(stagesOf(out[0])).toEqual([[4, dec1(23), dec1(30)]]);
      expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 420 });
      expect(sleepNight(out, '2026-12-02')?.staged).toBe(true);
    });

    it('prefers real inBed sleep over an overlapping awake-only staged record', () => {
      const out = groupAppleSleep([
        s(WATCH, 'awake', dec1(23), dec1(24)), // staged, 0 min asleep
        s(PHONE, 'inBed', dec1(23), dec1(31)), // unstaged, 480 min asleep
      ]);
      expect(out).toHaveLength(1);
      expect(out[0].stages).toBeUndefined();
      expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
    });

    it('prefers real inBed sleep when a staged Watch dies early (under half of top asleep minutes)', () => {
      const out = groupAppleSleep([
        s(WATCH, 'asleepCore', dec1(23), dec1(23, 30)), // staged, 30 min asleep (< 240)
        s(PHONE, 'inBed', dec1(23), dec1(31)), // unstaged, 480 min asleep
      ]);
      expect(out).toHaveLength(1);
      expect(out[0].stages).toBeUndefined();
      expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
    });

    it('prefers the staged source when asleep minutes are equal', () => {
      const out = groupAppleSleep([s('a.unstaged', 'inBed', dec1(23), dec1(31)), s('z.staged', 'asleepCore', dec1(23), dec1(31))]);
      expect(out).toHaveLength(1);
      expect(stagesOf(out[0])).toEqual([[4, dec1(23), dec1(31)]]);
      expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
      expect(sleepNight(out, '2026-12-02')?.staged).toBe(true);
    });

    it('prefers the lowest sourceId when minutes and staging are equal, whatever the input order', () => {
      const b = s('b.source', 'asleepCore', dec1(23), dec1(31));
      const a = s('a.source', 'asleepDeep', dec1(23, 30), dec1(31, 30));
      for (const input of [[a, b], [b, a]]) {
        const out = groupAppleSleep(input);
        expect(out).toHaveLength(1);
        expect(stagesOf(out[0])).toEqual([[5, dec1(23, 30), dec1(31, 30)]]);
        expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 480 });
        expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ deep: 480 });
      }
    });

    it('keeps every session of the winner in a cluster chained through another source', () => {
      // Phone's one long inBed overlaps both Watch sessions (split by a 2 h gap), so all three form
      // one cluster. Watch has 2 x 210 = 420 asleep, phone 360: both Watch sessions are kept.
      const out = groupAppleSleep([
        s(WATCH, 'asleepCore', dec1(22), dec1(25, 30)),
        s(WATCH, 'asleepCore', dec1(27, 30), dec1(31)),
        s(PHONE, 'inBed', dec1(24), dec1(30)),
      ]);
      expect(out).toHaveLength(2);
      expect(out.map((x) => x.startTime)).toEqual([dec1(22), dec1(27, 30)]);
      expect(sleepByWakeDate(out)).toEqual({ '2026-12-02': 420 });
      expect(sleepNight(out, '2026-12-02')?.minutes).toEqual({ light: 420 });
    });
  });
});
