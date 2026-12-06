import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Single-password login. The session cookie is "<id>.<expiresAtMs>.<hmac>", signed with SESSION_SECRET.
// The signature lets the proxy check it without the database; route handlers also look the
// session up in the Session table (by hashSessionId), so logging out really ends it.

export const SESSION_COOKIE = 'coffee_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export const MIN_PASSWORD_LENGTH = 12;
export const MIN_SECRET_LENGTH   = 32;

// More than MAX_FAILED_LOGINS attempts from one IP inside the window → 429 until they age out.
export const MAX_FAILED_LOGINS = 5;
export const LOGIN_WINDOW_MS   = 15 * 60 * 1000;

function hmac(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

// Hash both sides first so timingSafeEqual always compares equal-length buffers.
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function newSessionToken(secret: string, now = Date.now()): { id: string; expiresAt: Date; token: string } {
  const id = randomBytes(32).toString('base64url');
  const expiresAt = now + SESSION_MAX_AGE_SEC * 1000;
  const payload = `${id}.${expiresAt}`;
  return { id, expiresAt: new Date(expiresAt), token: `${payload}.${hmac(secret, payload)}` };
}

// Signature and expiry only — the caller still has to find the session in the database.
export function readSessionToken(token: string | undefined, secret: string, now = Date.now()): { id: string; expiresAt: Date } | null {
  const parts = token?.split('.') ?? [];
  if (parts.length !== 3) return null;
  const [id, expires, sig] = parts;
  if (!id || !safeEqual(sig, hmac(secret, `${id}.${expires}`))) return null;
  const expiresAt = Number(expires);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return null;
  return { id, expiresAt: new Date(expiresAt) };
}

// The Session table stores this instead of the id, so a leaked row can't be replayed as a cookie.
export function hashSessionId(id: string): string {
  return createHash('sha256').update(id).digest('hex');
}

export function checkPassword(input: string, expected: string): boolean {
  return safeEqual(input, expected);
}

// Browsers always send Origin on cross-site POST/PUT/DELETE; non-browser clients may omit it.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

export function getAuthEnv(): { password: string; secret: string } {
  const password = process.env.APP_PASSWORD;
  const secret   = process.env.SESSION_SECRET;
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`APP_PASSWORD must be set and at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`SESSION_SECRET must be set and at least ${MIN_SECRET_LENGTH} characters`);
  }
  return { password, secret };
}
