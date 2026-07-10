import { NextRequest, NextResponse } from 'next/server';
import {
  validateLoginInput,
  isRateLimited,
  recordAttempt,
  getUserByUsername,
  verifyPassword,
  hashPassword,
  createSession,
  seedAdminUser,
} from '@/app/lib/auth';

// Real bcrypt hash computed once at module load. A hand-typed fake hash isn't
// guaranteed to be a parseable bcrypt string, in which case compareSync would
// bail out early and the unknown-user path would return measurably faster.
const DUMMY_HASH = hashPassword('timing-attack-equalizer');

// Ensure the default admin exists on first request
let seeded = false;
function ensureSeeded() {
  if (!seeded) { seedAdminUser(); seeded = true; }
}

const GENERIC_ERROR = 'Invalid username or password.';

export async function POST(req: NextRequest) {
  ensureSeeded();

  // Only trust x-forwarded-for in production (where a real reverse proxy sets it).
  // In dev anyone can spoof this header, which would defeat the rate limiter.
  const isProd = process.env.NODE_ENV === 'production';
  const ip = isProd
    ? (req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? '127.0.0.1')
    : '127.0.0.1';

  // Rate limit check
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please try again in 15 minutes.' },
      { status: 429 }
    );
  }

  // Parse and validate body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  if (typeof body !== 'object' || body === null) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const { username, password } = body as Record<string, unknown>;

  const validationError = validateLoginInput(
    String(username ?? ''),
    String(password ?? '')
  );
  if (validationError) {
    recordAttempt(ip, false);
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  // Look up user — same timing path whether user exists or not (bcrypt dummy compare)
  const user = getUserByUsername(String(username).trim().toLowerCase());

  const passwordMatch = user
    ? verifyPassword(String(password), user.password_hash)
    : verifyPassword(String(password), DUMMY_HASH); // dummy to prevent timing attack

  if (!user || !passwordMatch) {
    recordAttempt(ip, false);
    // Uniform delay is handled by bcrypt cost factor
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
  }

  // Create session
  const token = createSession(user.id, ip);
  recordAttempt(ip, true);

  const res = NextResponse.json({ ok: true });

  res.cookies.set('session', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: isProd,
    path: '/',
    maxAge: 8 * 60 * 60, // 8 hours
  });

  return res;
}
