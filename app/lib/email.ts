import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendEmail({
  to,
  toName,
  subject,
  body,
}: {
  to: string;
  toName?: string;
  subject: string;
  body: string;
}) {
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  const fromName = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

  if (!fromEmail) throw new Error('RESEND_FROM_EMAIL is not set in .env.local');

  const { data, error } = await resend.emails.send({
    from: `${fromName} <${fromEmail}>`,
    to: toName ? `${toName} <${to}>` : to,
    subject,
    text: body,
  });

  if (error) throw new Error(error.message);
  return data;
}
