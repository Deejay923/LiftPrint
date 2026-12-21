import { sleepByWakeDate } from '@/lib/health';
import { hrStats } from '@/lib/hrWindows';
import { countVerdict } from '@/lib/watchSessions';
import { sleepNight, readingsDuring } from '@/lib/sleepStages';

import { fakeHeart, fakeOxygen, fakeSessions, fakeSleep } from '../fakeHealth';

// The Maestro health flow relies on these numbers; keep the fake and the DEMO backup in step.
describe('fake Health Connect data', () => {
  it('sleeps 7 h 28 min on Thu 26 Nov, the night the DEMO backup has', () => {
    expect(sleepByWakeDate(fakeSleep())['2026-11-26']).toBe(448);
  });
  it('has stages and oxygen readings inside the night', () => {
    const night = sleepNight(fakeSleep(), '2026-11-26')!;
    expect(night.staged).toBe(true);
    const o2 = readingsDuring(night, fakeOxygen());
    expect(o2.map((r) => r.value)).toEqual([96, 94, 95, 97]);
  });
  it('gives a walk that counts and a sauna that is too short', () => {
    const rows = fakeSessions().map((s) => ({
      id: s.id, date: s.startTime.slice(0, 10), start_time: s.startTime, end_time: s.endTime, exercise_type: s.exerciseType, title: s.title, source: s.source, auto_recorded: 0,
    }));
    expect(countVerdict(rows.find((r) => r.id === 'fake-walk')!, [])).toBe('counts');
    expect(countVerdict(rows.find((r) => r.id === 'fake-sauna')!, [])).toBe('short');
  });
  it('draws heart rate for any range', () => {
    const a = new Date('2026-11-26T12:00:00Z');
    const b = new Date('2026-11-26T13:00:00Z');
    const buckets = fakeHeart(a, b, 5);
    expect(buckets).toHaveLength(12);
    expect(hrStats(buckets, a.getTime(), b.getTime())).not.toBeNull();
  });
});
