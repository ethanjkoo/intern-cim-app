import type { Buyer } from '../types';

export function mapBuyer(b: Record<string, unknown>): Buyer {
  return {
    id: b.id as number,
    name: b.name as string,
    email: b.email as string,
    company: b.company as string,
    teaserStatus: b.teaser_status as Buyer['teaserStatus'],
    ndaStatus: b.nda_status as Buyer['ndaStatus'],
    cimStatus: b.cim_status as Buyer['cimStatus'],
    zohoRecordId: b.zoho_record_id as string,
    zohoModule: b.zoho_module as string,
    lastReplyAt: b.last_reply_at as string,
    lastReplySubject: (b.last_reply_subject as string) || undefined,
    lastReplyHasAttachment: !!(b.last_reply_has_attachment as number),
    replyType: ((b.reply_type as string) || '') as Buyer['replyType'],
    pinned: !!(b.pinned as number),
    hasNewReply: !!(b.has_new_reply as number),
    transcriptCount: (b.transcript_count as number) ?? 0,
  };
}

export async function fileToText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function sendViaZoho(params: {
  emailType: string;
  buyer: Buyer;
  dealId: number;
  dealName: string;
  subject: string;
  body: string;
  files: (File | null)[];
  fresh?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const { emailType, buyer, dealId, dealName, subject, body, files, fresh } = params;
  const validFiles = files.filter((f): f is File => !!f);
  const filesBase64 = await Promise.all(validFiles.map(fileToBase64));
  const fileNames = validFiles.map(f => f.name);
  const res = await fetch('/zoho', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emailType, buyer, dealId, dealName, subject, emailBody: body,
      filesBase64, fileNames,
      zohoRecordId: buyer.zohoRecordId,
      zohoModule: buyer.zohoModule,
      fresh: fresh ?? false,
    }),
  });
  return res.json();
}
