import { shapeFacts } from '../probe.android';

jest.mock('react-native-health-connect', () => ({
  SleepStageType: { AWAKE: 1, LIGHT: 4, DEEP: 5 },
  ExerciseType: { RUNNING: 56 },
}));

it('describes sleep stages, heart rate samples and workouts without any values', () => {
  expect(shapeFacts('SleepSession', [{ stages: [{ stage: 4 }, { stage: 5 }, { stage: 4 }] }, { stages: [] }])).toEqual([
    'sessions with stages: 1 of 2',
    'stages: LIGHT ×2, DEEP ×1',
  ]);
  expect(shapeFacts('HeartRate', [{ samples: [{ time: '2026-12-15T01:00:00Z' }, { time: '2026-12-15T02:00:00Z' }] }])).toEqual([
    'samples per day: 12-15: 2',
  ]);
  expect(shapeFacts('ExerciseSession', [{ exerciseType: 56, exerciseRoute: { type: 'CONSENT_REQUIRED' } }])).toEqual([
    'types: RUNNING ×1',
    'route: CONSENT_REQUIRED ×1',
    'with segments: 0, with laps: 0',
  ]);
  expect(shapeFacts('Distance', [{}])).toEqual([]);
});
