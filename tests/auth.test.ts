import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  SESSION_MAX_AGE_SEC, checkPassword, getAuthEnv, hashSessionId, isSameOrigin, newSessionToken, readSessionToken,
} from '../src/lib/auth';

const SECRET = 'x'.repeat(32);
const NOW = 1_700_000_000_000;

describe('newSessionToken / readSessionToken', () => {
  it('round-trips a fresh token', () => {
    const s = newSessionToken(SECRET, NOW);
    expect(readSessionToken(s.token, SECRET, NOW)).toEqual({ id: s.id, expiresAt: s.expiresAt });
  });
  it('expires after the max age', () => {
    const s = newSessionToken(SECRET, NOW);
    expect(s.expiresAt.getTime()).toBe(NOW + SESSION_MAX_AGE_SEC * 1000);
    expect(readSessionToken(s.token, SECRET, s.expiresAt.getTime())).toBeNull();
  });
  it('gives every session a different id', () => {
    expect(newSessionToken(SECRET, NOW).id).not.toBe(newSessionToken(SECRET, NOW).id);
  });
  it('rejects a token signed with another secret', () => {
    const s = newSessionToken('y'.repeat(32), NOW);
    expect(readSessionToken(s.token, SECRET, NOW)).toBeNull();
  });
  it('rejects a token with a pushed-out expiry', () => {
    const [id, , sig] = newSessionToken(SECRET, NOW).token.split('.');
    expect(readSessionToken(`${id}.${NOW * 2}.${sig}`, SECRET, NOW)).toBeNull();
  });
  it('rejects the old "<expires>.<hmac>" format', () => {
    expect(readSessionToken(`${NOW + 1000}.abc`, SECRET, NOW)).toBeNull();
  });
  it('rejects missing and malformed tokens', () => {
    expect(readSessionToken(undefined, SECRET, NOW)).toBeNull();
    expect(readSessionToken('', SECRET, NOW)).toBeNull();
    expect(readSessionToken('a.b.c.d', SECRET, NOW)).toBeNull();
  });
});

describe('hashSessionId', () => {
  it('is stable and does not echo the id', () => {
    expect(hashSessionId('abc')).toBe(hashSessionId('abc'));
    expect(hashSessionId('abc')).not.toContain('abc');
  });
});

describe('checkPassword', () => {
  it('accepts the exact password', () => expect(checkPassword('correct horse', 'correct horse')).toBe(true));
  it('rejects anything else',      () => expect(checkPassword('correct hors', 'correct horse')).toBe(false));
});

describe('getAuthEnv', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('returns the configured values', () => {
    vi.stubEnv('APP_PASSWORD', 'p'.repeat(12));
    vi.stubEnv('SESSION_SECRET', SECRET);
    expect(getAuthEnv()).toEqual({ password: 'p'.repeat(12), secret: SECRET });
  });
  it('rejects a short password', () => {
    vi.stubEnv('APP_PASSWORD', 'p'.repeat(11));
    vi.stubEnv('SESSION_SECRET', SECRET);
    expect(() => getAuthEnv()).toThrow(/APP_PASSWORD/);
  });
  it('rejects a short secret', () => {
    vi.stubEnv('APP_PASSWORD', 'p'.repeat(12));
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(31));
    expect(() => getAuthEnv()).toThrow(/SESSION_SECRET/);
  });
  it('rejects missing values', () => {
    vi.stubEnv('APP_PASSWORD', '');
    vi.stubEnv('SESSION_SECRET', '');
    expect(() => getAuthEnv()).toThrow();
  });
});

describe('isSameOrigin', () => {
  const req = (headers: Record<string, string>) => new Request('https://shop.example/api/menus', { method: 'POST', headers });

  it('allows a matching Origin',     () => expect(isSameOrigin(req({ host: 'shop.example', origin: 'https://shop.example' }))).toBe(true));
  it('allows requests with no Origin', () => expect(isSameOrigin(req({ host: 'shop.example' }))).toBe(true));
  it('blocks another site',          () => expect(isSameOrigin(req({ host: 'shop.example', origin: 'https://evil.example' }))).toBe(false));
  it('blocks a garbage Origin',      () => expect(isSameOrigin(req({ host: 'shop.example', origin: 'null' }))).toBe(false));
});
