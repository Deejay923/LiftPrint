import { isEmulator } from '../lib/emulator';

describe('isEmulator', () => {
  it('recognises Android emulators', () => {
    expect(isEmulator('android', { Fingerprint: 'google/sdk_gphone64_x86_64/emu64xa:16/BE2A', Model: 'sdk_gphone64_x86_64' })).toBe(true);
    expect(isEmulator('android', { Fingerprint: 'generic/vbox86p/vbox86p', Model: 'Custom Phone' })).toBe(true);
  });
  it('is false on real phones and other platforms', () => {
    expect(isEmulator('android', { Fingerprint: 'google/husky/husky:16/BP4A', Model: 'Pixel 8 Pro' })).toBe(false);
    expect(isEmulator('android', undefined)).toBe(false);
    expect(isEmulator('ios', { Model: 'sdk_gphone' })).toBe(false);
  });
});
