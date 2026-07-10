import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/auth/logout'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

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
