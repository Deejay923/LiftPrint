import { REST_CHANNELS, restChannelFor } from '../workoutNotifications';

describe('rest alert channel', () => {
  it('maps each choice to its own channel, none when off', () => {
    expect(restChannelFor('sound')).toBe(REST_CHANNELS.sound);
    expect(restChannelFor('vibrate')).toBe(REST_CHANNELS.vibrate);
    expect(restChannelFor('off')).toBeNull();
    expect(REST_CHANNELS.sound).not.toBe(REST_CHANNELS.vibrate);
  });
});
