import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../lib/auth';

export const GET = withAuth(async (_req: NextRequest, db: Database.Database) => {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const result: Record<string, unknown> = {};
  for (const row of rows) {
    try { result[row.key] = JSON.parse(row.value); } catch { result[row.key] = row.value; }
  }
  return NextResponse.json(result);
}, 'Failed to load settings');

export const PUT = withAuth(async (req: NextRequest, db: Database.Database) => {
  const body = await req.json();
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  db.transaction(() => {
    for (const [key, value] of Object.entries(body)) {
      upsert.run(key, JSON.stringify(value));
    }
  })();
  return NextResponse.json({ success: true });
}, 'Failed to save settings');
