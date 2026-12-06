import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, isSameOrigin } from '@/lib/auth';
import { deleteSession } from '@/lib/session';
import { handle } from '@/lib/api-server';

// Deletes the session row too, so a copied cookie stops working.
export function POST(request: NextRequest) {
  return handle(async () => {
    if (!isSameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    await deleteSession(request.cookies.get(SESSION_COOKIE)?.value);
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE);
    return res;
  });
}
