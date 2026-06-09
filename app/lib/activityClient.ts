export function postActivity(
  dealId: number,
  buyerId: number | null,
  action: string,
  details: string,
): void {
  // fire-and-forget — activity logging is non-critical
  fetch('/api/activity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dealId, buyerId, action, details }),
  });
}
