import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from './db';
import { LOGIN_WINDOW_MS, MAX_FAILED_LOGINS, SESSION_COOKIE, getAuthEnv, hashSessionId, newSessionToken, readSessionToken } from './auth';

// The secure session check (the proxy only checks the cookie's signature).
// Call it next to the data: in route handlers via authed(), and in server layouts.
export const getSession = cache(async (): Promise<{ expiresAt: Date } | null> => {
  // Read the cookie first: it makes the caller render per request (never prerendered at build,
  // when the auth env may not exist yet), and no cookie needs no secret.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { secret } = getAuthEnv();
  const parsed = readSessionToken(token, secret);
  if (!parsed) return null;
  return prisma.session.findFirst({
    where:  { id: hashSessionId(parsed.id), expiresAt: { gt: new Date() } },
    select: { expiresAt: true },
  });
});

export async function createSession(): Promise<{ token: string; expiresAt: Date }> {
  const { secret } = getAuthEnv();
  const { id, expiresAt, token } = newSessionToken(secret);
  await prisma.session.create({ data: { id: hashSessionId(id), expiresAt } });
  await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  return { token, expiresAt };
}

export async function deleteSession(token: string | undefined): Promise<void> {
  const parsed = readSessionToken(token, getAuthEnv().secret);
  if (parsed) await prisma.session.deleteMany({ where: { id: hashSessionId(parsed.id) } });
}

// Vercel overwrites x-forwarded-for with the real client IP first.
export function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
}

// Records this attempt first and then counts, so a burst of parallel guesses can't all slip
// under the limit. True when the IP is over the limit and the password must not be checked.
export async function loginRateLimited(ip: string): Promise<boolean> {
  const since = new Date(Date.now() - LOGIN_WINDOW_MS);
  await prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: since } } });
  await prisma.loginAttempt.create({ data: { ip } });
  const attempts = await prisma.loginAttempt.count({ where: { ip, createdAt: { gte: since } } });
  return attempts > MAX_FAILED_LOGINS;
}

export async function clearLoginAttempts(ip: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({ where: { ip } });
}
