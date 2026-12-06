import { NextResponse } from 'next/server';
import { SESSION_COOKIE, checkPassword, getAuthEnv, isSameOrigin } from '@/lib/auth';
import { clearLoginAttempts, clientIp, createSession, loginRateLimited } from '@/lib/session';
import { handle } from '@/lib/api-server';

const FAIL_DELAY_MS = 1000;

export function POST(request: Request) {
  return handle(async () => {
    if (!isSameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { password } = getAuthEnv();
    const ip = clientIp(request);
    if (await loginRateLimited(ip)) {
      return NextResponse.json({ error: 'too many attempts' }, { status: 429 });
    }

    const body = (await request.json()) as { password?: unknown };
    const input = typeof body.password === 'string' ? body.password : '';
    if (!checkPassword(input, password)) {
      await new Promise(r => setTimeout(r, FAIL_DELAY_MS)); // slows down guessing
      return NextResponse.json({ error: 'wrong password' }, { status: 401 });
    }

    await clearLoginAttempts(ip);
    const { token, expiresAt } = await createSession();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path:     '/',
      expires:  expiresAt,
    });
    return res;
  });
}
