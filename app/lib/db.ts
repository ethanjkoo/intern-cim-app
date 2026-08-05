import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { DEMO_MODE } from './demo';
import { seedDemoData } from './demoSeed';

// DB_PATH lets a deployment relocate the database — the demo on Vercel points it at
// /tmp, the only writable path in a Lambda. Unset it and nothing changes.
const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'ardent.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.pragma('foreign_keys = ON');
    initializeSchema(db);

    // In demo mode the database is ephemeral (/tmp, per instance), so every cold
    // start lands here with an empty file and re-seeds itself.
    if (DEMO_MODE) seedDemoData(db);
  }
  return db;
}

function initializeSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS deals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      teaser_file TEXT DEFAULT '',
      cim_file TEXT DEFAULT '',
      nda_file TEXT DEFAULT '',
      stage TEXT DEFAULT 'upload',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS buyers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deal_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      company TEXT DEFAULT '',
      teaser_status TEXT DEFAULT 'pending',
      nda_status TEXT DEFAULT 'none',
      cim_status TEXT DEFAULT 'none',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deal_id INTEGER NOT NULL,
      buyer_id INTEGER,
      action TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      last_login TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      ip_address TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip TEXT NOT NULL,
      success INTEGER NOT NULL DEFAULT 0,
      attempted_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
    CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip, attempted_at);
    CREATE INDEX IF NOT EXISTS idx_buyers_deal_id ON buyers(deal_id);
    -- activity_log is append-only and queried by deal_id + created_at (deal log,
    -- /api/activity, weekly-review). Without this every read is a full table scan.
    CREATE INDEX IF NOT EXISTS idx_activity_deal_time ON activity_log(deal_id, created_at);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Safe column migrations for deals
  try { db.exec("ALTER TABLE deals ADD COLUMN color TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE deals ADD COLUMN emoji TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE deals ADD COLUMN logo  TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE deals ADD COLUMN mode TEXT DEFAULT 'automatic'"); } catch {}

  // Safe column migrations for buyers
  try { db.exec("ALTER TABLE buyers ADD COLUMN pinned INTEGER DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE buyers ADD COLUMN zoho_record_id TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE buyers ADD COLUMN zoho_module TEXT DEFAULT 'Contacts'"); } catch {}
  try { db.exec("ALTER TABLE buyers ADD COLUMN last_email_sync TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE buyers ADD COLUMN last_reply_at TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE buyers ADD COLUMN reply_type TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE buyers ADD COLUMN has_new_reply INTEGER DEFAULT 0"); } catch {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS email_quota (
      date TEXT NOT NULL UNIQUE,
      sent_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS email_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      zoho_message_id TEXT NOT NULL UNIQUE,
      deal_id INTEGER NOT NULL,
      buyer_id INTEGER NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('in', 'out')),
      classified_status TEXT NOT NULL DEFAULT '',
      subject TEXT DEFAULT '',
      received_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE,
      FOREIGN KEY (buyer_id) REFERENCES buyers(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_email_events_deal ON email_events(deal_id);
    CREATE INDEX IF NOT EXISTS idx_email_events_buyer ON email_events(buyer_id);
    CREATE INDEX IF NOT EXISTS idx_email_events_buyer_dir_time ON email_events(buyer_id, direction, received_at DESC);
    -- weekly-review filters globally on classified_status + received_at window; the
    -- buyer-leading index above can't serve those, so add a status/time index.
    CREATE INDEX IF NOT EXISTS idx_email_events_status_time ON email_events(classified_status, received_at);

    CREATE TABLE IF NOT EXISTS transcripts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      buyer_id INTEGER NOT NULL,
      deal_id INTEGER NOT NULL,
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      source TEXT DEFAULT 'manual',     -- 'manual' now; external service name later
      external_id TEXT DEFAULT '',      -- future external-service reference
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (buyer_id) REFERENCES buyers(id) ON DELETE CASCADE,
      FOREIGN KEY (deal_id)  REFERENCES deals(id)  ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_transcripts_buyer ON transcripts(buyer_id);

    -- TEST-ONLY: a local stand-in for the Zoho "inbox". Rows here are mocked
    -- inbound replies for a seeded test deal. When a deal has any rows in this
    -- table, GET /api/emails/sync processes these instead of calling Zoho, so the
    -- real Sync Replies button can be exercised end-to-end without a live CRM.
    CREATE TABLE IF NOT EXISTS mock_inbound_emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id TEXT NOT NULL UNIQUE,
      deal_id INTEGER NOT NULL,
      buyer_id INTEGER NOT NULL,
      subject TEXT DEFAULT '',
      body TEXT DEFAULT '',
      from_email TEXT DEFAULT '',
      has_attachment INTEGER DEFAULT 0,
      received_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE,
      FOREIGN KEY (buyer_id) REFERENCES buyers(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_mock_inbound_deal  ON mock_inbound_emails(deal_id);
    CREATE INDEX IF NOT EXISTS idx_mock_inbound_buyer ON mock_inbound_emails(buyer_id);
  `);

  // Double-clicking Save (or Save racing a send) used to insert the same buyer
  // twice. Guarded so installs that already contain duplicates keep working —
  // POST /api/buyers also dedups via SELECT-before-INSERT, which covers those.
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_buyers_deal_email ON buyers(deal_id, email)'); } catch {}

  // Safe column migration for email_events (for installs before has_attachment was added)
  try { db.exec('ALTER TABLE email_events ADD COLUMN has_attachment INTEGER DEFAULT 0'); } catch {}
  try { db.exec("ALTER TABLE email_events ADD COLUMN from_email TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE email_events ADD COLUMN body TEXT DEFAULT ''"); } catch {}
}

const DAILY_QUOTA = 100;

export function checkQuota(dbInstance: Database.Database): { count: number; exceeded: boolean; today: string } {
  const today = new Date().toISOString().slice(0, 10);
  const row = dbInstance.prepare('SELECT sent_count FROM email_quota WHERE date = ?').get(today) as { sent_count: number } | undefined;
  const count = row?.sent_count ?? 0;
  return { count, exceeded: count >= DAILY_QUOTA, today };
}

export function incrementQuota(dbInstance: Database.Database, today: string): void {
  dbInstance.prepare(`
    INSERT INTO email_quota (date, sent_count) VALUES (?, 1)
    ON CONFLICT(date) DO UPDATE SET sent_count = sent_count + 1
  `).run(today);
}

export function decrementQuota(dbInstance: Database.Database, today: string): void {
  dbInstance.prepare(`
    UPDATE email_quota SET sent_count = MAX(0, sent_count - 1) WHERE date = ?
  `).run(today);
}

export function getSetting<T>(db: Database.Database, key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try { return { ...(fallback as object), ...JSON.parse(row.value) } as T; } catch { return fallback; }
}

// Buyers for a deal, each annotated with the subject/attachment flag of their most
// recent inbound email. Shared by the deal GET/PUT routes so the shape stays in sync.
export function getBuyersWithLastReply(db: Database.Database, dealId: number | string) {
  return db.prepare(`
    SELECT b.*,
      (SELECT subject        FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_subject,
      (SELECT has_attachment FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_has_attachment,
      (SELECT COUNT(*)       FROM transcripts WHERE buyer_id = b.id) AS transcript_count
    FROM buyers b WHERE b.deal_id = ?
  `).all(dealId);
}