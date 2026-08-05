import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../../lib/auth';
import { DEMO_MODE } from '../../../lib/demo';
import { resetDemoData } from '../../../lib/demoSeed';

// Wipe and re-seed the demo database. 404s outside demo mode so the endpoint
// does not exist at all on a real deployment.
export const POST = withAuth(async (_req: NextRequest, db: Database.Database) => {
  if (!DEMO_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  resetDemoData(db);
  return NextResponse.json({ success: true });
}, 'Failed to reset demo data');
