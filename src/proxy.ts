import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, getAuthEnv, readSessionToken } from '@/lib/auth';
import { LOGIN_PATH } from '@/lib/config';

// The storefront (/ and /menu) is public; the back office (/management) and the API need the login cookie.
// This is only the fast, signature-only check: route handlers and the management layout
// also look the session up in the database (src/lib/session.ts).
function isStorefront(pathname: string): boolean {
  return pathname === '/' || pathname === '/menu' || pathname.startsWith('/menu/');
}

function isLogin(pathname: string): boolean {
  return pathname === LOGIN_PATH || pathname === '/api/auth/login';
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isStorefront(pathname)) return NextResponse.next();

  // MENU_ONLY=1 publishes just the customer menu: everything else answers 404.
  if (process.env.MENU_ONLY === '1') {
    return new NextResponse('Not found', { status: 404 });
  }

  if (isLogin(pathname)) return NextResponse.next();
  const { secret } = getAuthEnv();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (readSessionToken(token, secret)) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  // Only the back office redirects to the login page; any other path answers 404,
  // so guessing URLs doesn't reveal where the login page is.
  if (pathname === '/management' || pathname.startsWith('/management/')) {
    return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  }
  return new NextResponse('Not found', { status: 404 });
}

export const config = {
  // Everything except Next internals and static files in public/ (incl. menu photos).
  matcher: ['/((?!_next/|assets/|icons/|menu-photos/|promo/|manifest.json|favicon.ico).*)'],
};
