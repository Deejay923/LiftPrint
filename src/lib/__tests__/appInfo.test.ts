import { Linking, Share } from 'react-native';

import {
  FEEDBACK_EMAIL,
  appVersionLabel,
  deviceLabel,
  feedbackBody,
  feedbackMailto,
  feedbackSubject,
  sendFeedback,
} from '../appInfo';

describe('appVersionLabel', () => {
  it('shows the version and the build id from app.config.js', () => {
    expect(appVersionLabel({ name: 'LiftPrint', slug: 'liftprint', version: '1.0.0', extra: { buildId: '77bac08 2026-12-16' } })).toBe(
      '1.0.0 (77bac08 2026-12-16)',
    );
  });

  it('says dev when there is no build id', () => {
    expect(appVersionLabel({ name: 'LiftPrint', slug: 'liftprint', version: '1.0.0' })).toBe('1.0.0 (dev)');
    expect(appVersionLabel(null)).toBe('? (dev)');
  });
});

describe('deviceLabel', () => {
  it('adds the maker when the model leaves it out', () => {
    expect(deviceLabel('android', { Manufacturer: 'samsung', Model: 'SM-S928B', Release: '16' }, 36)).toBe('Samsung SM-S928B, Android 16');
  });

  it('does not repeat a maker already in the model', () => {
    expect(deviceLabel('android', { Manufacturer: 'Google', Model: 'Google Pixel 8', Release: '16' }, 36)).toBe('Google Pixel 8, Android 16');
  });

  it('copes with missing fields', () => {
    expect(deviceLabel('android', {}, 36)).toBe('Unknown phone, Android 36');
  });
});

describe('feedback email', () => {
  const version = '1.0.0 (77bac08 2026-12-16)';
  const device = 'Google Pixel 8, Android 16';

  it('puts the version in the subject and version + phone in the body', () => {
    expect(feedbackSubject(version)).toBe('LiftPrint feedback (1.0.0 (77bac08 2026-12-16))');
    const body = feedbackBody(version, device);
    expect(body).toContain(`LiftPrint ${version}`);
    expect(body).toContain(device);
    // Room to type comes before the details.
    expect(body.indexOf('What happened')).toBeLessThan(body.indexOf('---'));
  });

  it('adds recent errors only when there are some', () => {
    expect(feedbackBody(version, device, '')).not.toContain('Recent errors');
    expect(feedbackBody(version, device, 'health sync: boom')).toMatch(/Recent errors.*\nhealth sync: boom$/);
  });

  it('builds an encoded mailto link to the feedback address', () => {
    const url = feedbackMailto(version, device);
    expect(url.startsWith(`mailto:${FEEDBACK_EMAIL}?subject=`)).toBe(true);
    expect(url).not.toMatch(/[ \n]/);
    const params = new URLSearchParams(url.split('?')[1]);
    expect(params.get('body')).toBe(feedbackBody(version, device));
  });
});

describe('sendFeedback', () => {
  afterEach(() => jest.restoreAllMocks());

  it('opens the email app', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await sendFeedback();
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^mailto:/));
    expect(share).not.toHaveBeenCalled();
  });

  it('falls back to the share sheet when no app handles email', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No Activity found'));
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await sendFeedback();
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('LiftPrint') }));
  });
});
