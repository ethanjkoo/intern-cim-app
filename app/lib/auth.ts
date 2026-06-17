import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { type NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { getDb } from './db';

const SESSION_HOURS = 8;
const MAX_ATTEMPTS = 5;
const RATE_WINDOW_MINUTES = 15;
const BCRYPT_ROUNDS = 12;

// --- Password ---

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

// --- Input validation ---

export function validateLoginInput(username: string, password: string): string | null {
  if (!username || typeof username !== 'string') return 'Username is required.';
  if (username.length < 3 || username.length > 50) return 'Invalid credentials.';
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) return 'Invalid credentials.';
  if (!password || typeof password !== 'string') return 'Password is required.';
  if (password.length < 1 || password.length > 128) return 'Invalid credentials.';
  return null;
}

// --- Session management ---

export function createSession(userId: number, ip: string): string {
  const db = getDb();
  // Opportunistic cleanup on a low-frequency path (login). Without this, sessions,
  // login_attempts, and email_quota grow unbounded for the life of the database.
  purgeExpiredAuthRows(db);
  const token = crypto.randomBytes(32).toString('hex');
  // Use SQLite datetime math to keep format consistent with datetime('now') comparisons.
  const expiresAt = db.prepare(`SELECT datetime('now', '+${SESSION_HOURS} hours') as t`).get() as { t: string };
  const expiresAtStr = expiresAt.t;

  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at, ip_address)
    VALUES (?, ?, ?, ?)
  `).run(token, userId, expiresAtStr, ip);

  db.prepare(`UPDATE users SET last_login = datetime('now') WHERE id = ?`).run(userId);

  return token;
}

export function validateSession(token: string): { id: number; username: string } | null {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;

  const db = getDb();
  const row = db.prepare(`
    SELECT u.id, u.username
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ? AND s.expires_at > datetime('now')
  `).get(token) as { id: number; username: string } | undefined;

  return row ?? null;
}

export function deleteSession(token: string): void {
  if (!token) return;
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

// Reap expired/aged rows so auth tables don't grow without bound.
// login_attempts only matters within RATE_WINDOW_MINUTES; keep a 1-day buffer.
// email_quota is keyed by day and only today's row is read; keep a week for ad-hoc review.
export function purgeExpiredAuthRows(db = getDb()): void {
  db.prepare(`DELETE FROM sessions WHERE expires_at <= datetime('now')`).run();
  db.prepare(`DELETE FROM login_attempts WHERE attempted_at < datetime('now', '-1 day')`).run();
  db.prepare(`DELETE FROM email_quota WHERE date < date('now', '-7 days')`).run();
}

// --- Rate limiting ---

export function isRateLimited(ip: string): boolean {
  const db = getDb();
  // SQLite datetime() stores "YYYY-MM-DD HH:MM:SS" (space, no T/Z).
  // JS toISOString() produces "YYYY-MM-DDTHH:MM:SS.mmmZ" — space < T in ASCII
  // so the ISO string always compares as GREATER than stored values, making the
  // window query return 0 and the limiter never fire. Use SQLite's own now math.
  const row = db.prepare(`
    SELECT COUNT(*) as count FROM login_attempts
    WHERE ip = ? AND success = 0
      AND attempted_at > datetime('now', ? || ' minutes')
  `).get(ip, `-${RATE_WINDOW_MINUTES}`) as { count: number };

  return row.count >= MAX_ATTEMPTS;
}

export function recordAttempt(ip: string, success: boolean): void {
  getDb()
    .prepare('INSERT INTO login_attempts (ip, success) VALUES (?, ?)')
    .run(ip, success ? 1 : 0);
}

// --- User lookup ---

export function getUserByUsername(
  username: string
): { id: number; username: string; password_hash: string } | null {
  return (
    (getDb()
      .prepare('SELECT id, username, password_hash FROM users WHERE username = ?')
      .get(username) as { id: number; username: string; password_hash: string }) ?? null
  );
}

// --- Request helper ---

export function getSessionUser(req: NextRequest): { id: number; username: string } | null {
  const token = req.cookies.get('session')?.value;
  if (!token) return null;
  return validateSession(token);
}

// --- Route handler wrapper ---

// Wraps a route handler with the standard auth check + error envelope.
// The generic `ctx` carries Next.js route context (e.g. `{ params }` for dynamic
// segments), so dynamic routes can use this wrapper too instead of re-implementing
// the auth/try-catch boilerplate. Errors are logged before being flattened to a 500.
export function withAuth<C = unknown>(
  handler: (req: NextRequest, db: Database.Database, ctx: C) => Promise<NextResponse>,
  errMsg = 'Internal server error',
) {
  return async (req: NextRequest, ctx: C): Promise<NextResponse> => {
    if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
      return await handler(req, getDb(), ctx);
    } catch (err) {
      console.error(`[withAuth] ${errMsg}:`, err);
      return NextResponse.json({ error: errMsg }, { status: 500 });
    }
  };
}

// --- Seed default admin (runs once on first boot) ---

export function seedAdminUser(): void {
  const db = getDb();
  const existing = (
    db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
  ).count;
  if (existing > 0) return;

  const defaultPassword = process.env.ADMIN_PASSWORD ?? 'ArdentAdmin2024!';
  db.prepare(
    'INSERT INTO users (username, password_hash) VALUES (?, ?)'
  ).run('admin', hashPassword(defaultPassword));

  if (!process.env.ADMIN_PASSWORD) {
    console.log('\n================================================');
    console.log('  DEFAULT ADMIN CREDENTIALS (change immediately)');
    console.log('  Username : admin');
    console.log('  Password : ArdentAdmin2024!');
    console.log('  Set ADMIN_PASSWORD env var to override.');
    console.log('================================================\n');
  }
}
