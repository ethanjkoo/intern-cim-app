// Token is stored on the global object so it survives Next.js hot-module reloads in dev
const g = global as typeof globalThis & {
  _zohoToken: string | null;
  _zohoTokenExpiry: number | null;
  _zohoTokenRefresh: Promise<string> | null;
};
g._zohoToken ??= null;
g._zohoTokenExpiry ??= null;
g._zohoTokenRefresh ??= null;

export async function getZohoAccessToken(): Promise<string> {
  if (g._zohoToken && g._zohoTokenExpiry && Date.now() < g._zohoTokenExpiry - 300000) {
    return g._zohoToken;
  }

  // Single-flight: concurrent callers with an expired token share one refresh
  // instead of each hitting the OAuth endpoint.
  if (!g._zohoTokenRefresh) {
    g._zohoTokenRefresh = refreshAccessToken().finally(() => {
      g._zohoTokenRefresh = null;
    });
  }
  return g._zohoTokenRefresh;
}

async function refreshAccessToken(): Promise<string> {
  const clientId = process.env.ZOHO_CLIENT_ID;
  const clientSecret = process.env.ZOHO_CLIENT_SECRET;
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Zoho credentials not configured — check .env.local');
  }

  const res = await fetch('https://accounts.zoho.com/oauth/v2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  });

  const data = await res.json();
  if (!data.access_token) throw new Error(`Zoho auth failed: ${JSON.stringify(data)}`);

  g._zohoToken = data.access_token;
  g._zohoTokenExpiry = Date.now() + 55 * 60 * 1000;
  return g._zohoToken!;
}
