/**
 * Tests the session logic in lib/api.js against a fake server (a custom axios adapter):
 * the token is attached, an expired token triggers ONE refresh for many parallel requests,
 * auth endpoints never trigger a refresh, and a failed refresh ends the session.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, errorMessage, getAccessToken, setAccessToken, setSessionExpiredHandler } from '../lib/api';

function respond(config, status, data) {
  const response = { data, status, statusText: String(status), headers: {}, config };
  if (status >= 400) {
    const err = new Error(`HTTP ${status}`);
    err.config = config;
    err.response = response;
    err.isAxiosError = true;
    return Promise.reject(err);
  }
  return Promise.resolve(response);
}

let calls;
let refreshWorks;

beforeEach(() => {
  calls = [];
  refreshWorks = true;
  setAccessToken('old-token');
  api.defaults.adapter = (config) => {
    calls.push({ url: config.url, auth: config.headers.Authorization });
    if (config.url === '/auth/refresh') {
      return refreshWorks ? respond(config, 200, { access_token: 'new-token', user: { id: 1 } }) : respond(config, 401, { detail: 'Session expired' });
    }
    if (config.url === '/auth/login') return respond(config, 401, { detail: 'Invalid email or password' });
    // Protected endpoints accept only the new token.
    return config.headers.Authorization === 'Bearer new-token' ? respond(config, 200, { ok: config.url }) : respond(config, 401, { detail: 'expired' });
  };
});

describe('api session handling', () => {
  it('refreshes once for many parallel 401s, then replays every request', async () => {
    const results = await Promise.all([api.get('/dashboard'), api.get('/alerts'), api.get('/meta')]);
    expect(results.map((r) => r.data.ok)).toEqual(['/dashboard', '/alerts', '/meta']);
    expect(calls.filter((c) => c.url === '/auth/refresh')).toHaveLength(1);
    expect(getAccessToken()).toBe('new-token');
  });

  it('does not try to refresh when the login itself fails (old bug B2)', async () => {
    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();
    expect(calls.map((c) => c.url)).toEqual(['/auth/login']);
  });

  it('ends the session when the refresh token is no longer valid', async () => {
    refreshWorks = false;
    const expired = vi.fn();
    setSessionExpiredHandler(expired);
    await expect(api.get('/dashboard')).rejects.toBeTruthy();
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });
});

describe('errorMessage', () => {
  const err = (status, data) => ({ response: { status, data } });
  it('uses the server message', () => expect(errorMessage(err(409, { detail: 'Email taken' }))).toBe('Email taken'));
  it('formats validation errors', () => {
    expect(errorMessage(err(422, { detail: [{ loc: ['body', 'amount'], msg: 'Input should be greater than 0' }] }))).toBe('Amount: Input should be greater than 0');
    expect(errorMessage(err(422, { detail: [{ loc: ['body'], msg: 'Value error, daily_estimate too big' }] }))).toBe('daily_estimate too big');
  });
  it('includes the request id for server errors', () => expect(errorMessage(err(500, { detail: 'x', request_id: 'abc123' }))).toBe('Server error (reference abc123). Please try again later.'));
  it('explains network failures', () => expect(errorMessage({})).toMatch(/Cannot reach/));
  it('explains rate limiting', () => expect(errorMessage(err(429, {}))).toMatch(/Too many/));
});
