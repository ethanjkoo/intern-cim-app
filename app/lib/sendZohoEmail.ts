type Buyer = {
  name: string;
  email: string;
  company: string;
};

type SendEmailParams = {
  emailType: 'teaser' | 'nda' | 'cim' | 'thankyou';
  buyer: Buyer;
  dealName: string;
  subject: string;
  emailBody: string;
};

export async function sendZohoEmail(params: SendEmailParams): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch('/api/zoho', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.error || 'Failed to send email' };
    return { success: true };
  } catch {
    return { success: false, error: 'Network error — could not reach Zoho API' };
  }
}

export async function checkZohoConnection(): Promise<{ connected: boolean; message: string }> {
  try {
    const res = await fetch('/api/zoho');
    const data = await res.json();
    return data;
  } catch {
    return { connected: false, message: 'Could not reach Zoho API' };
  }
}