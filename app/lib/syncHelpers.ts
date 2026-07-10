export interface ZohoEmail {
  message_id: string;
  subject: string;
  content: string;
  sent: boolean;
  from: { email: string; user_name: string };
  time: string;
  attachments?: Array<unknown>;
  attachment?: Array<unknown> | Record<string, unknown>;
  has_attachment?: boolean | number;
  attachment_count?: number;
}

export interface BuyerRow {
  id: number;
  deal_id: number;
  name: string;
  email: string;
  zoho_record_id: string;
  zoho_module: string;
  nda_status: string;
  last_reply_at: string;
  reply_type: string;
  pinned: number;
}

/**
 * Maps over `items` running at most `limit` async tasks at once, preserving
 * result order. Bounds outbound Zoho concurrency: high enough to overlap network
 * latency, low enough to avoid tripping Zoho's rate/concurrency limits. A task
 * that rejects rejects the whole map, so callers should swallow per-item errors.
 */
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker),
  );
  return results;
}

// Free / consumer email domains: "search all contacts at this domain" would
// return unrelated strangers, never a deal colleague — so domain expansion skips
// them. Skipping also avoids mis-attributing a random person's reply to a buyer.
export const CONSUMER_EMAIL_DOMAINS = new Set<string>([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'yahoo.com', 'ymail.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'msn.com',
]);

export const STATUS_RANK: Record<string, number> = {
  nda_signed: 4, redlined: 3, declined: 2, replied: 1, no_response: 0, none: 0,
};

export const REPLY_RANK: Record<string, number> = {
  signed: 3, redlined: 2, declined: 2,
};

export function higherStatus(a: string, b: string): string {
  return (STATUS_RANK[a] ?? 0) >= (STATUS_RANK[b] ?? 0) ? a : b;
}
