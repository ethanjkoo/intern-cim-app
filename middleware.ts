import { NextRequest, NextResponse } from 'next/server';
import { DEMO_MODE, DEMO_SESSION_TOKEN } from './app/lib/demo';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/auth/logout'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Demo mode has no login screen — the visitor is handed a pre-seeded session.
  if (DEMO_MODE && pathname === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  const isPublic =
    PUBLIC_PATHS.some(p => pathname === p || pathname.startsWith(p + '/')) ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    pathname === '/logo.png';

  // Forward pathname so the layout server component can skip auth on /login
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);

  if (isPublic) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const token = request.cookies.get('session')?.value;

  // Basic format check — full DB validation happens in layout.tsx
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    // Demo mode: instead of bouncing to a login screen, hand out the seeded
    // session. It goes on the response for subsequent requests AND into the
    // forwarded request headers, because layout.tsx reads the *request* cookies
    // and would otherwise still see nothing on this first hit.
    if (DEMO_MODE) {
      const others = (request.headers.get('cookie') ?? '')
        .split(';')
        .map(c => c.trim())
        .filter(c => c && !c.startsWith('session='));
      requestHeaders.set('cookie', [...others, `session=${DEMO_SESSION_TOKEN}`].join('; '));
      const res = NextResponse.next({ request: { headers: requestHeaders } });
      res.cookies.set('session', DEMO_SESSION_TOKEN, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
      return res;
    }

    // API calls get a JSON 401 the client can handle; redirecting them to
    // /login would hand fetch() an HTML page and break res.json() parsing.
    if (pathname.startsWith('/api/') || pathname === '/zoho' || pathname.startsWith('/zoho/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
