/**
 * @jest-environment node
 */
import { getJson } from '../http';
import { FoodSourceError } from '../types';

const respond = (status: number, body: string) =>
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status }));

afterEach(() => jest.restoreAllMocks());

async function kindOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof FoodSourceError ? e.kind : 'other';
  }
}

describe('getJson failures', () => {
  it('parses JSON', async () => {
    respond(200, '{"a":1}');
    await expect(getJson('https://x.test')).resolves.toEqual({ a: 1 });
  });

  it('a non-JSON answer is an error, not "offline"', async () => {
    respond(200, '<html>Account required</html>');
    expect(await kindOf(getJson('https://x.test'))).toBe('error');
  });

  it('a network failure is offline', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    expect(await kindOf(getJson('https://x.test'))).toBe('offline');
  });

  it('429 is a rate limit, 5xx is busy, 404 is null when allowed', async () => {
    respond(429, '');
    expect(await kindOf(getJson('https://x.test'))).toBe('limit');
    respond(503, '');
    expect(await kindOf(getJson('https://x.test'))).toBe('busy');
    respond(404, '');
    await expect(getJson('https://x.test', { allow404: true })).resolves.toBeNull();
  });
});
