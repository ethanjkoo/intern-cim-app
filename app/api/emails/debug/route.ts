// Debug route — shows raw Zoho email data + classifier breakdown for a buyer
// GET /api/emails/debug?buyerId=5&dealId=1
// Visit in browser, check the JSON response

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { getSessionUser } from '../../../lib/auth';
import { getZohoAccessToken } from '../../../lib/zoho';
import { classifyEmailDebug, subjectMatchesDeal, MIN_SCORE } from '../../../lib/emailClassifier';
import { DEMO_MODE } from '../../../lib/demo';

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // This route only ever proxies raw Zoho responses, so it has nothing to show in
  // demo mode. 404 rather than let it reach getZohoAccessToken(), which it calls
  // without a try/catch and would surface as an unhandled 500.
  if (DEMO_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const buyerId = searchParams.get('buyerId');

  if (!buyerId) {
    return NextResponse.json({ error: 'Pass ?buyerId=X' }, { status: 400 });
  }

  const db = getDb();
  const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(buyerId) as Record<string, unknown> | undefined;
  if (!buyer) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });

  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(buyer.deal_id as number) as Record<string, unknown> | undefined;

  const accessToken = await getZohoAccessToken();
  const zohoModule = (buyer.zoho_module as string) || 'Contacts';
  const contactId = buyer.zoho_record_id as string;

  if (!contactId) {
    return NextResponse.json({ error: 'Buyer has no zoho_record_id', buyer });
  }

  const headers = { Authorization: `Zoho-oauthtoken ${accessToken}` };

  const v8Res = await fetch(`https://www.zohoapis.com/crm/v8/${zohoModule}/${contactId}/emails`, { headers });
  const v8Raw = await v8Res.json();

  const v8Emails = (v8Raw.Emails ?? v8Raw.data ?? []) as Record<string, unknown>[];

  const summarise = (raw: Record<string, unknown>, status: number) => {
    const emails = (raw.Emails ?? raw.data ?? []) as Record<string, unknown>[];
    const inbound = emails.filter(e => e.sent === false);
    return {
      status,
      total: emails.length,
      inbound: inbound.length,
      outbound: emails.filter(e => e.sent === true).length,
      raw_if_empty: emails.length === 0 ? raw : undefined,
      first_inbound_raw: inbound.slice(0, 3),
      emails: emails.map(e => ({
        message_id: e.message_id,
        subject: e.subject,
        sent: e.sent,
        time: e.time,
        from: e.from,
        attachments: e.attachments,
        attachment: (e as Record<string, unknown>).attachment,
        has_attachment: (e as Record<string, unknown>).has_attachment,
        attachment_count: (e as Record<string, unknown>).attachment_count,
        all_keys: Object.keys(e),
        subject_contains_deal_name: typeof e.subject === 'string' && typeof deal?.name === 'string'
          ? e.subject.toLowerCase().includes((deal.name as string).toLowerCase())
          : false,
      })),
    };
  };

  const firstInbound = v8Emails.find(e => e.sent === false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- probing unknown Zoho API shapes
  const extractContent = (j: any): string => {
    if (!j) return '(null response)';
    const candidates = [
      j?.data?.[0]?.content, j?.data?.[0]?.body, j?.data?.content, j?.data?.body,
      j?.content, j?.body, j?.Emails?.[0]?.content, j?.Emails?.[0]?.body,
    ];
    const found = candidates.find(c => typeof c === 'string' && c.length > 0);
    return found ?? `(not found — top keys: ${Object.keys(j).join(', ')})`;
  };

  const bodyTests: Record<string, unknown> = {};

  if (firstInbound?.message_id) {
    const msgId    = firstInbound.message_id as string;
    const threadId = firstInbound.thread_id  as string | undefined;

    const rA = await fetch(`https://www.zohoapis.com/crm/v8/${zohoModule}/${contactId}/Emails/${msgId}`, { headers });
    const jA = await rA.json().catch(() => null);
    bodyTests['A_capital_Emails_crm'] = {
      status: rA.status,
      content_preview: typeof jA?.Emails?.[0]?.content === 'string'
        ? jA.Emails[0].content.slice(0, 300)
        : extractContent(jA),
      all_keys: jA?.Emails?.[0] ? Object.keys(jA.Emails[0]) : [],
    };

    const rB = await fetch(`https://www.zohoapis.com/v8/${zohoModule}/${contactId}/Emails/${msgId}`, { headers });
    const jB = await rB.json().catch(() => null);
    bodyTests['B_capital_Emails_no_crm'] = {
      status: rB.status,
      content_preview: typeof jB?.Emails?.[0]?.content === 'string'
        ? jB.Emails[0].content.slice(0, 300)
        : extractContent(jB),
    };

    const r1 = await fetch(`https://www.zohoapis.com/crm/v8/${zohoModule}/${contactId}/emails/${msgId}`, { headers });
    const j1 = await r1.json().catch(() => null);
    bodyTests['1_lowercase_emails'] = { status: r1.status, content: extractContent(j1) };

    if (threadId) {
      const r2 = await fetch(`https://www.zohoapis.com/crm/v8/${zohoModule}/${contactId}/Emails/${threadId}`, { headers });
      const j2 = await r2.json().catch(() => null);
      bodyTests['2_capital_Emails_thread_id'] = { status: r2.status, content: extractContent(j2) };
    }
  } else {
    bodyTests['note'] = 'No inbound emails found to test with';
  }

  // ── Classifier breakdown for each inbound matching email ─────────────────
  const classifierResults: unknown[] = [];
  const matchingInbound = v8Emails.filter(
    e => e.sent === false && subjectMatchesDeal((e.subject as string) ?? '', (deal?.name as string) ?? '')
  );

  for (const email of matchingInbound) {
    const msgId = email.message_id as string;
    let body = '';
    if (msgId) {
      const bodyRes = await fetch(
        `https://www.zohoapis.com/crm/v8/${zohoModule}/${contactId}/Emails/${msgId}`,
        { headers }
      );
      if (bodyRes.ok) {
        const bodyJson = await bodyRes.json().catch(() => null);
        body = (bodyJson?.Emails?.[0]?.content ?? '') as string;
      }
    }

    const subject = (email.subject as string) ?? '';
    const debug = classifyEmailDebug(subject, body);

    classifierResults.push({
      message_id: msgId,
      subject,
      time: email.time,
      raw_body_preview: body.slice(0, 500),
      classifier: {
        cleaned_text_preview: debug.cleanedText.slice(0, 500),
        scores: debug.scores,
        min_score_threshold: MIN_SCORE,
        result: debug.result,
        firing_rules: debug.firingRules,
      },
    });
  }

  return NextResponse.json({
    buyer: { id: buyer.id, name: buyer.name, email: buyer.email, zoho_record_id: contactId, zoho_module: zohoModule },
    deal: { id: deal?.id, name: deal?.name },
    v8: summarise(v8Raw, v8Res.status),
    body_tests: bodyTests,
    classifier_breakdown: classifierResults,
  });
}
