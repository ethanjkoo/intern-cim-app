'use client';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTemplates, type Templates } from './context/TemplatesContext';

type Buyer = {
  id?: number;
  name: string;
  email: string;
  company: string;
  teaserStatus: 'pending' | 'sent' | 'interested' | 'not_interested';
  ndaStatus: 'none' | 'sent' | 'signed' | 'declined';
  cimStatus: 'none' | 'sent';
  zohoRecordId?: string;
  zohoModule?: string;
  lastReplyAt?: string;
  lastReplySubject?: string;
  replyType?: 'signed' | 'redlined' | 'declined' | '';
  pinned?: boolean;
};

type CrmContact = { id: string; name: string; email: string; company: string; title: string; module: string };

function mapBuyer(b: Record<string, unknown>): Buyer {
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
    replyType: ((b.reply_type as string) || '') as Buyer['replyType'],
    pinned: !!(b.pinned as number),
  };
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function sendViaZoho(params: {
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
  const fileNames   = validFiles.map(f => f.name);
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

type Deal = {
  id: number;
  name: string;
  teaserFile: string;
  cimFile: string;
  ndaFile: string;
  buyers: Buyer[];
  stage: 'upload' | 'outreach' | 'nda' | 'complete';
  createdAt: string;
  color: string;
  emoji: string;
  logo: string;
};

type Modal =
  | { type: 'email_preview'; emailType: 'teaser' | 'nda' | 'cim' | 'thankyou' | 'redline_accept' | 'redline_decline'; buyerIndex?: number }
  | { type: 'compose'; emailType: keyof Templates; buyerIndex: number; fresh?: boolean }
  | { type: 'send_confirm'; count: number }
  | { type: 'send_success'; count: number }
  | { type: 'send_error' }
  | { type: 'email_templates' }
  | { type: 'redline_confirm'; buyerIndex: number; decision: 'accept' | 'decline' }
  | { type: 'resend_all_confirm' }
  | null;

const COLORS = {
  navy: '#0a1f3d',
  navyLight: '#152d54',
  navyMid: '#1e3a6e',
  accent: '#2563eb',
  accentLight: '#3b82f6',
  gold: '#f59e0b',
  green: '#10b981',
  red: '#ef4444',
  purple: '#8b5cf6',
  bg: '#f0f2f7',
  white: '#ffffff',
  border: '#e2e8f0',
  text: '#1e293b',
  muted: '#64748b',
};

export default function Home() {
  const [view, setView] = useState<'dashboard' | 'deal'>('dashboard');
  const [modal, setModal] = useState<Modal>(null);
  const [zohoConnected, setZohoConnected] = useState(false);
  const [quotaToday, setQuotaToday] = useState(0);
  const [sendingTeaser, setSendingTeaser] = useState(false);
  const [teaserSelected, setTeaserSelected] = useState<Set<string>>(new Set());
  const [isSyncing, setIsSyncing] = useState(false);
  const [resendingAll, setResendingAll] = useState(false);
  const [movingBuyer, setMovingBuyer] = useState<number | null>(null);
  const [dragOverBucket, setDragOverBucket] = useState<NdaBucket | null>(null);
  const [draggingBuyerId, setDraggingBuyerId] = useState<number | null>(null);
  const dragBuyerRef = useRef<{ buyerId: number; sourceBucket: NdaBucket } | null>(null);
  const [replyingNda, setReplyingNda] = useState<Record<number, boolean>>({});
  const [redlineConfirmSending, setRedlineConfirmSending] = useState(false);
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeExtraFile, setComposeExtraFile] = useState<File | null>(null);
  const [composeSending, setComposeSending] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [deals, setDeals] = useState<Deal[]>([]);

  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);
  const [step, setStep] = useState(0);
  const [dealName, setDealName] = useState('');
  const [dealColor, setDealColor] = useState('');
  const [dealEmoji, setDealEmoji] = useState('');
  const [dealLogo, setDealLogo] = useState('');
  const [teaserFile, setTeaserFile] = useState<File | null>(null);
  const [cimFile, setCimFile] = useState<File | null>(null);
  const [ndaFile, setNdaFile] = useState<File | null>(null);
  const [buyers, setBuyers] = useState<Buyer[]>([]);

  const { templates, company } = useTemplates();

  // CRM picker state
  const [crmContacts, setCrmContacts] = useState<CrmContact[]>([]);
  const [crmSearch, setCrmSearch] = useState('');
  const [crmPage, setCrmPage] = useState(1);
  const [crmHasMore, setCrmHasMore] = useState(false);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmSelected, setCrmSelected] = useState<Set<string>>(new Set());
  const crmDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const crmListRef = useRef<HTMLDivElement>(null);

  const loadDeals = async () => {
    try {
      const res = await fetch('/api/deals');
      const data = await res.json();
      const mapped: Deal[] = (data.deals || []).map((d: Record<string, unknown>) => ({
        id: d.id as number,
        name: d.name as string,
        teaserFile: d.teaser_file as string,
        cimFile: d.cim_file as string,
        ndaFile: d.nda_file as string,
        stage: d.stage as Deal['stage'],
        createdAt: new Date((d.created_at as string).replace(' ', 'T'))
          .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        color: (d.color as string) || '',
        emoji: (d.emoji as string) || '',
        logo: (d.logo as string) || '',
        buyers: ((d.buyers as Record<string, unknown>[]) || []).map(mapBuyer),
      }));
      setDeals(mapped);
    } catch {
      console.error('[DB] Failed to load deals');
    }
  };

  useEffect(() => {
    loadDeals();
    fetch('/zoho').then(r => r.json()).then(d => { setZohoConnected(d.connected ?? false); setQuotaToday(d.quotaToday ?? 0); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (step === 1) {
      setCrmSearch(''); setCrmSelected(new Set()); loadCrmContacts(1, '', false);
    }
    if (step === 2) {
      setTeaserSelected(new Set(buyers.map(b => b.email)));
    }
  }, [step]);

  const loadCrmContacts = async (pageNum: number, searchStr: string, append: boolean) => {
    const savedScrollTop = append ? (crmListRef.current?.scrollTop ?? 0) : 0;
    setCrmLoading(true);
    try {
      const params = new URLSearchParams({ per_page: '50', page: String(pageNum) });
      if (searchStr) params.set('search', searchStr);
      const res = await fetch(`/zoho/contacts?${params}`);
      const data = await res.json();
      const contacts: CrmContact[] = data.contacts || [];
      setCrmContacts(prev => append ? [...prev, ...contacts] : contacts);
      setCrmHasMore(data.hasMore ?? false);
      setCrmPage(pageNum);
      if (append) {
        requestAnimationFrame(() => {
          if (crmListRef.current) crmListRef.current.scrollTop = savedScrollTop;
        });
      }
    } catch {
      console.error('[CRM] Failed to load contacts');
    } finally {
      setCrmLoading(false);
    }
  };

  const ensureSaved = async (): Promise<{ dealId: number; currentBuyers: Buyer[] }> => {
    const stageMap: Record<number, Deal['stage']> = { 0: 'upload', 1: 'upload', 2: 'outreach', 3: 'nda', 4: 'complete' };
    const currentStage = stageMap[step];

    if (activeDeal && activeDeal.id > 0) {
      await fetch(`/api/deals/${activeDeal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: dealName,
          teaserFile: teaserFile?.name || activeDeal.teaserFile,
          cimFile: cimFile?.name || activeDeal.cimFile,
          ndaFile: ndaFile?.name || activeDeal.ndaFile,
          stage: currentStage,
          color: dealColor,
          emoji: dealEmoji,
          logo: dealLogo,
        }),
      });
      // Save any buyers added since last save (those without an id)
      const updatedBuyers = await Promise.all(buyers.map(async (buyer) => {
        if (!buyer.id) {
          const br = await fetch('/api/buyers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dealId: activeDeal.id, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
          });
          const bd = await br.json();
          return { ...buyer, id: bd.buyer.id } as Buyer;
        }
        return buyer;
      }));
      setBuyers(updatedBuyers);
      return { dealId: activeDeal.id, currentBuyers: updatedBuyers };
    } else {
      const res = await fetch('/api/deals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: dealName || 'Untitled Deal',
          teaserFile: teaserFile?.name || '',
          cimFile: cimFile?.name || '',
          ndaFile: ndaFile?.name || '',
          color: dealColor,
          emoji: dealEmoji,
          logo: dealLogo,
        }),
      });
      const data = await res.json();
      const newId: number = data.deal.id;
      const savedBuyers = await Promise.all(buyers.map(async (buyer) => {
        const br = await fetch('/api/buyers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dealId: newId, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
        });
        const bd = await br.json();
        return { ...buyer, id: bd.buyer.id } as Buyer;
      }));
      const newDeal: Deal = {
        id: newId, name: dealName || 'Untitled Deal',
        teaserFile: teaserFile?.name || '', cimFile: cimFile?.name || '', ndaFile: ndaFile?.name || '',
        stage: currentStage,
        createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        color: dealColor, emoji: dealEmoji, logo: dealLogo,
        buyers: savedBuyers,
      };
      setActiveDeal(newDeal);
      setBuyers(savedBuyers);
      return { dealId: newId, currentBuyers: savedBuyers };
    }
  };

  const showToast = (msg: string, ok: boolean) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ msg, ok });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  };

  const steps = ['Upload Docs', 'Add Buyers', 'Send Teaser', 'NDA Tracking', 'Summary'];
  const stageConfig: Record<string, { label: string; color: string; bg: string; icon: string }> = {
    upload:   { label: 'Upload',      color: '#92400e', bg: '#fef3c7', icon: '📁' },
    outreach: { label: 'Outreach',    color: '#1e40af', bg: '#dbeafe', icon: '📤' },
    nda:      { label: 'NDA',         color: '#5b21b6', bg: '#ede9fe', icon: '🤝' },
    complete: { label: 'Complete',    color: '#065f46', bg: '#d1fae5', icon: '✅' },
  };


  // replyType buckets — shared between Step 3 (NDA tracking) and Step 4 (summary)
  const { noReplyBuyers, signedBuyers, redlinedBuyers, declinedBuyers, safeboxBuyers } = useMemo(() => {
    const withIdx = buyers.map((b, i) => ({ b, i }));
    return {
      // Truly no reply yet — teaser sent but no matching email found at all
      noReplyBuyers:  withIdx.filter(({ b }) => !b.replyType && !b.lastReplyAt && b.teaserStatus === 'sent'),
      // Replied but classifier couldn't categorise — needs manual review
      safeboxBuyers:  withIdx.filter(({ b }) => !b.replyType && !!b.lastReplyAt),
      signedBuyers:   withIdx.filter(({ b }) => b.replyType === 'signed'),
      redlinedBuyers: withIdx.filter(({ b }) => b.replyType === 'redlined'),
      declinedBuyers: withIdx.filter(({ b }) => b.replyType === 'declined'),
    };
  }, [buyers]);

  const openNewDeal = () => {
    setActiveDeal(null); setStep(0); setDealName('');
    setDealColor(''); setDealEmoji(''); setDealLogo('');
    setTeaserFile(null); setCimFile(null); setNdaFile(null); setBuyers([]);
    setView('deal');
  };

  const openExistingDeal = (deal: Deal) => {
    setActiveDeal(deal); setDealName(deal.name); setBuyers(deal.buyers);
    setDealColor(deal.color || ''); setDealEmoji(deal.emoji || ''); setDealLogo(deal.logo || '');
    setTeaserFile(null); setCimFile(null); setNdaFile(null);
    const stageMap: Record<string, number> = { upload: 0, outreach: 2, nda: 3, complete: 4 };
    setStep(stageMap[deal.stage] || 0);
    setView('deal');
  };

  const saveDeal = async () => {
    await ensureSaved();
    setView('dashboard');
    await loadDeals();
  };

  const moveBuyer = async (buyerId: number, target: NdaBucket) => {
    const buyer = buyers.find(b => b.id === buyerId);
    if (!buyer) return;
    const replyType =
      target === 'signed'   ? 'signed'   :
      target === 'redlined' ? 'redlined' :
      target === 'declined' ? 'declined' : '';
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const body: Record<string, unknown> = { replyType, pinned: 1 };
    if (target === 'noReply') body.lastReplyAt = '';
    else if (target === 'safebox' && !buyer.lastReplyAt) body.lastReplyAt = now;
    await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBuyers(prev => prev.map(b => {
      if (b.id !== buyerId) return b;
      return {
        ...b,
        replyType: replyType as Buyer['replyType'],
        lastReplyAt: target === 'noReply' ? '' : (target === 'safebox' && !b.lastReplyAt ? now : b.lastReplyAt),
        pinned: true,
      };
    }));
    setMovingBuyer(null);
    setDraggingBuyerId(null);
  };

  const unpinBuyer = async (buyerId: number) => {
    await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: 0 }),
    });
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, pinned: false } : b));
    setMovingBuyer(null);
  };

  const syncReplies = async () => {
    if (!activeDeal?.id) return;
    setIsSyncing(true);
    try {
      const syncRes = await fetch(`/api/emails/sync?dealId=${activeDeal.id}`);
      const syncData = await syncRes.json();
      if (syncData.error) throw new Error(syncData.error);

      const dealRes = await fetch(`/api/deals/${activeDeal.id}`);
      const dealData = await dealRes.json();
      if (dealData.deal?.buyers) {
        setBuyers((dealData.deal.buyers as Record<string, unknown>[]).map(mapBuyer));
      }

      const { updated } = syncData as { updated: number };
      showToast(
        updated > 0
          ? `${updated} buyer${updated > 1 ? 's' : ''} updated from replies`
          : 'No new replies found',
        updated > 0,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync failed — check Zoho connection', false);
    } finally {
      setIsSyncing(false);
    }
  };

  const deleteDeal = async (id: number) => {
    if (!confirm('Delete this deal?')) return;
    if (id > 0) await fetch(`/api/deals/${id}`, { method: 'DELETE' });
    await loadDeals();
  };

  const sendTeaser = async () => {
    if (!teaserFile) {
      showToast('Please attach the teaser file before sending. Go back to "Upload Docs" to select it.', false);
      return;
    }
    setSendingTeaser(true);
    let successCount = 0;
    let failCount = 0;

    const { dealId, currentBuyers } = await ensureSaved();
    const targetBuyers = currentBuyers.filter(b => teaserSelected.has(b.email));

    const sendResults = await Promise.all(targetBuyers.map(async (buyer) => {
      const { subject, body } = resolveTemplate('teaser', buyer.name);
      const result = await sendViaZoho({ emailType: 'teaser', buyer, dealId, dealName, subject, body, files: [teaserFile, ndaFile] });
      if (result.success && buyer.id) {
        await Promise.all([
          fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teaserStatus: 'sent' }) }),
          fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'teaser_sent', details: buyer.email }) }),
        ]);
      }
      return result.success;
    }));

    successCount = sendResults.filter(Boolean).length;
    failCount = sendResults.filter(r => !r).length;

    setSendingTeaser(false);
    if (failCount === 0) {
      setBuyers(prev => prev.map(b => teaserSelected.has(b.email) ? { ...b, teaserStatus: 'sent' as const } : b));
      setModal({ type: 'send_success', count: successCount });
    } else {
      if (successCount > 0) setBuyers(prev => prev.map(b => teaserSelected.has(b.email) ? { ...b, teaserStatus: 'sent' as const } : b));
      setModal({ type: 'send_error' });
    }
  };

  const openResend = (i: number) => {
    const buyer = buyers[i];
    const { subject, body } = resolveTemplate('teaser', buyer?.name);
    setComposeSubject(`Follow-Up: ${subject}`);
    setComposeBody(body);
    setComposeExtraFile(null);
    setComposeSending(false);
    setModal({ type: 'compose', emailType: 'teaser', buyerIndex: i, fresh: true });
  };

  const resendTeaserAll = async () => {
    if (!teaserFile) {
      showToast('Please re-attach the teaser file first — go back to Upload Docs.', false);
      return;
    }
    const noReply = buyers.filter(b => !b.replyType && b.teaserStatus === 'sent');
    if (noReply.length === 0) return;
    setResendingAll(true);
    const dealId = activeDeal?.id ?? 0;
    const resendResults = await Promise.all(noReply.map(async (buyer) => {
      const { subject, body } = resolveTemplate('teaser', buyer.name);
      const result = await sendViaZoho({ emailType: 'teaser', buyer, dealId, dealName, subject: `Follow-Up: ${subject}`, body, files: [teaserFile, ndaFile], fresh: true });
      if (result.success && buyer.id) {
        fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'teaser_resent', details: buyer.email }) });
      }
      return result.success;
    }));
    const success = resendResults.filter(Boolean).length;
    const fail = resendResults.filter(r => !r).length;
    setResendingAll(false);
    showToast(
      fail === 0 ? `Teaser resent to ${success} buyer${success !== 1 ? 's' : ''}` : `${success} sent, ${fail} failed`,
      fail === 0,
    );
  };

  const replyToRedline = async (buyerIndex: number, decision: 'accept' | 'decline') => {
    const buyer = buyers[buyerIndex];
    if (!buyer.id) return;
    setReplyingNda(prev => ({ ...prev, [buyerIndex]: true }));
    try {
      const res = await fetch('/api/emails/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyerId: buyer.id, dealId: activeDeal?.id ?? 0, decision }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Redlines ${decision === 'accept' ? 'accepted' : 'declined'} — reply sent to ${buyer.name}`, true);
      } else {
        showToast(data.error || 'Failed to send reply', false);
      }
    } catch {
      showToast('Failed to send reply', false);
    } finally {
      setReplyingNda(prev => ({ ...prev, [buyerIndex]: false }));
    }
  };

  const resolveTemplate = (type: keyof Templates, bName?: string) => {
    const t = templates[type];
    const replace = (s: string) => s
      .replace(/\[Deal Name\]/g, dealName || 'the deal')
      .replace(/\[Buyer Name\]/g, bName || '[Buyer Name]')
      .replace(/\[Signature\]/g, company.signature);
    return { subject: replace(t.subject), body: replace(t.body) };
  };

  const openCompose = (emailType: keyof Templates, buyerIndex: number) => {
    const buyer = buyers[buyerIndex];
    const { subject, body } = resolveTemplate(emailType, buyer?.name);
    const resolvedSubject =
      buyer?.lastReplySubject && ['thankyou', 'cim', 'followup'].includes(emailType)
        ? (buyer.lastReplySubject.startsWith('Re:') ? buyer.lastReplySubject : `Re: ${buyer.lastReplySubject}`)
        : subject;
    setComposeSubject(resolvedSubject);
    setComposeBody(body);
    setComposeExtraFile(null);
    setComposeSending(false);
    setModal({ type: 'compose', emailType, buyerIndex });
  };

  const sendCompose = async () => {
    if (!modal || modal.type !== 'compose') return;
    const { emailType, buyerIndex } = modal;
    const buyer = buyers[buyerIndex];
    if (!buyer) return;
    setComposeSending(true);
    const dealId = activeDeal?.id ?? 0;
    const stdFile =
      emailType === 'teaser' ? teaserFile :
      emailType === 'nda'    ? ndaFile :
      emailType === 'cim'    ? cimFile : null;
    const result = await sendViaZoho({
      emailType, buyer, dealId, dealName,
      subject: composeSubject, body: composeBody,
      files: [stdFile, composeExtraFile],
      fresh: modal.fresh ?? false,
    });
    if (result.success) {
      if (buyer.id) {
        const actionMap: Record<string, string> = {
          teaser: 'teaser_sent', cim: 'cim_sent', nda: 'nda_sent',
          thankyou: 'thankyou_sent', followup: 'followup_sent',
        };
        const updates: Promise<unknown>[] = [
          fetch('/api/activity', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dealId, buyerId: buyer.id, action: actionMap[emailType] ?? `${emailType}_sent`, details: buyer.email }),
          }),
        ];
        if (emailType === 'cim') {
          updates.push(fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cimStatus: 'sent' }) }));
          setBuyers(prev => prev.map((b, idx) => idx === buyerIndex ? { ...b, cimStatus: 'sent' as const } : b));
        }
        await Promise.all(updates);
      }
      setModal(null);
      showToast(`Email sent to ${buyer.name}`, true);
    } else {
      showToast(result.error || 'Failed to send', false);
    }
    setComposeSending(false);
  };

  const Toast = () => !toast ? null : (
    <div style={{
      position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)',
      background: toast.ok ? '#064e3b' : '#7f1d1d',
      color: '#fff', borderRadius: 10, padding: '11px 22px',
      fontSize: 13, fontWeight: 500, zIndex: 3000,
      boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
      maxWidth: 460, textAlign: 'center', lineHeight: 1.5,
      border: `1px solid ${toast.ok ? '#065f46' : '#991b1b'}`,
    }}>
      {toast.ok ? '✓ ' : '✗ '}{toast.msg}
    </div>
  );

  type NdaBucket = 'noReply' | 'signed' | 'redlined' | 'declined' | 'safebox';

  const MOVE_OPTS: Record<NdaBucket, { label: string; color: string; bg: string }> = {
    signed:   { label: '✅ Signed',   color: '#065f46', bg: '#d1fae5' },
    redlined: { label: '✏ Redlined',  color: '#1e40af', bg: '#dbeafe' },
    declined: { label: '❌ Declined',  color: '#991b1b', bg: '#fef2f2' },
    safebox:  { label: '⚠ Safebox',   color: '#c2410c', bg: '#fff7ed' },
    noReply:  { label: '⏳ No Reply',  color: '#475569', bg: '#f1f5f9' },
  };

  const BuyerCard = ({ b, i, bg, border, avatarBg, bucket }: { b: Buyer; i: number; bg: string; border: string; avatarBg: string; bucket: NdaBucket }) => {
    const btnBase: React.CSSProperties = { fontSize: 11, padding: '6px 0', borderRadius: 8, cursor: 'pointer', border: 'none', fontWeight: 600, flex: 1 };
    const isThisDragging = draggingBuyerId === b.id;
    return (
      <div style={{ background: bg, borderRadius: 12, border: `1px solid ${border}`, overflow: 'hidden', opacity: isThisDragging ? 0.4 : 1, transition: 'opacity 0.1s' }}>

        {/* Drag handle — only this strip is draggable */}
        <div
          draggable={!!b.id}
          onDragStart={e => {
            const id = b.id!;
            dragBuyerRef.current = { buyerId: id, sourceBucket: bucket };
            e.dataTransfer.effectAllowed = 'move';
            requestAnimationFrame(() => {
              if (dragBuyerRef.current?.buyerId === id) setDraggingBuyerId(id);
            });
          }}
          onDragEnd={() => { dragBuyerRef.current = null; setDraggingBuyerId(null); setDragOverBucket(null); }}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', cursor: b.id ? 'grab' : 'default', background: 'rgba(0,0,0,0.03)', borderBottom: `1px solid ${border}`, userSelect: 'none' }}>
          <span style={{ color: '#94a3b8', fontSize: 13, lineHeight: 1, flexShrink: 0 }}>⠿</span>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: avatarBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: COLORS.navy, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</div>
            <div style={{ fontSize: 10, color: COLORS.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.company || b.email}</div>
          </div>
        </div>

        {/* Card body */}
        <div style={{ padding: '10px 12px 12px' }}>
          {b.pinned && (
            <div style={{ fontSize: 9, fontWeight: 700, color: '#7c3aed', letterSpacing: 0.4, marginBottom: 8 }}>📌 MANUALLY SET</div>
          )}

          {bucket === 'noReply' && (
            <div style={{ display: 'flex', gap: 5 }}>
              <button onClick={() => openResend(i)} style={{ ...btnBase, background: COLORS.navy, color: '#fff' }}>↩ Resend</button>
              <button onClick={() => openCompose('followup', i)} style={{ ...btnBase, background: '#0e7490', color: '#fff' }}>✉ Follow Up</button>
            </div>
          )}

          {bucket === 'signed' && (
            <div style={{ display: 'flex', gap: 5 }}>
              {b.cimStatus === 'sent' ? (
                <div style={{ ...btnBase, flex: 1, background: '#dcfce7', color: '#166534', textAlign: 'center', lineHeight: '28px', borderRadius: 8, fontSize: 11, fontWeight: 600 }}>✓ CIM Sent</div>
              ) : (
                <button onClick={() => openCompose('cim', i)} style={{ ...btnBase, background: COLORS.green, color: '#fff' }}>📋 Send CIM</button>
              )}
              <button onClick={() => openCompose('followup', i)} style={{ ...btnBase, background: '#0e7490', color: '#fff' }}>✉ Follow Up</button>
            </div>
          )}

          {bucket === 'redlined' && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setModal({ type: 'redline_confirm', buyerIndex: i, decision: 'accept' })} style={{ ...btnBase, background: COLORS.green, color: '#fff' }}>✅ Accept</button>
              <button onClick={() => setModal({ type: 'redline_confirm', buyerIndex: i, decision: 'decline' })} style={{ ...btnBase, background: COLORS.red, color: '#fff' }}>❌ Decline</button>
            </div>
          )}

          {bucket === 'declined' && (
            <button onClick={() => openCompose('thankyou', i)} style={{ ...btnBase, width: '100%', background: COLORS.purple, color: '#fff' }}>🙏 Send Thank You</button>
          )}

          {bucket === 'safebox' && (
            <button onClick={() => openCompose('followup', i)} style={{ ...btnBase, width: '100%', background: '#0e7490', color: '#fff' }}>✉ Follow Up</button>
          )}

          {/* Move controls */}
          {b.id && (
            <div style={{ marginTop: 8 }}>
              {movingBuyer === b.id ? (
                <div style={{ background: 'rgba(0,0,0,0.03)', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: COLORS.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Move to column</div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {(Object.keys(MOVE_OPTS) as NdaBucket[]).filter(t => t !== bucket).map(t => (
                      <button key={t} onClick={() => moveBuyer(b.id!, t)}
                        style={{ fontSize: 10, padding: '4px 8px', borderRadius: 10, border: 'none', cursor: 'pointer', fontWeight: 600, background: MOVE_OPTS[t].bg, color: MOVE_OPTS[t].color }}>
                        {MOVE_OPTS[t].label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    {b.pinned && (
                      <button onClick={() => unpinBuyer(b.id!)}
                        style={{ fontSize: 10, padding: '4px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, cursor: 'pointer', background: '#fff', color: COLORS.muted, fontWeight: 600 }}>
                        🔓 Let sync control
                      </button>
                    )}
                    <button onClick={() => setMovingBuyer(null)}
                      style={{ fontSize: 10, padding: '4px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, cursor: 'pointer', background: '#fff', color: COLORS.muted }}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setMovingBuyer(b.id ?? null)}
                  style={{ width: '100%', fontSize: 11, padding: '6px 0', borderRadius: 8, border: `1px solid ${border}`, background: 'rgba(0,0,0,0.02)', color: b.pinned ? '#7c3aed' : COLORS.muted, cursor: 'pointer', fontWeight: 600 }}>
                  {b.pinned ? '📌 Pinned · Move column' : '↕ Move to column'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const ColHeader = ({ text, count, color, bg, action }: { text: string; count: number; color: string; bg: string; action?: React.ReactNode }) => (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: action ? 6 : 0 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color, background: bg, padding: '3px 9px', borderRadius: 20 }}>{text}</div>
        <div style={{ fontSize: 11, color: COLORS.muted }}>{count} buyer{count !== 1 ? 's' : ''}</div>
      </div>
      {action && <div>{action}</div>}
    </div>
  );

  const NdaEmpty = ({ msg }: { msg: string }) => (
    <div style={{ fontSize: 12, color: COLORS.muted, padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: `1px solid ${COLORS.border}` }}>{msg}</div>
  );

  const Spinner = ({ light = false }: { light?: boolean }) => (
    <span style={{
      width: 13, height: 13, display: 'inline-block',
      border: `2px solid ${light ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.15)'}`,
      borderTop: `2px solid ${light ? '#fff' : COLORS.navy}`,
      borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0,
    }} />
  );

  const NavBtn = ({ label, onClick }: { label: string; onClick: () => void }) => (
    <button onClick={onClick} className="nav-btn">{label}</button>
  );

  const ModalOverlay = () => {
    if (!modal) return null;
    const overlayStyle: React.CSSProperties = {
      position: 'fixed', inset: 0, background: 'rgba(10,31,61,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
      backdropFilter: 'blur(4px)',
    };
    const boxStyle: React.CSSProperties = {
      background: COLORS.white, borderRadius: 16, padding: '1.75rem',
      width: '100%', maxWidth: 560, maxHeight: '85vh', overflowY: 'auto',
      boxShadow: '0 25px 80px rgba(10,31,61,0.25)',
      border: `1px solid ${COLORS.border}`,
    };

    if (modal.type === 'email_preview') {
      const labels: Record<string, string> = {
        teaser: 'Teaser Outreach', nda: 'NDA Request', cim: 'CIM Delivery',
        thankyou: 'Thank You', redline_accept: 'Accept Redlines', redline_decline: 'Decline Redlines',
      };
      const icons: Record<string, string> = {
        teaser: '📤', nda: '🤝', cim: '📋', thankyou: '🙏', redline_accept: '✅', redline_decline: '❌',
      };
      const attachmentFile =
        modal.emailType === 'teaser' ? (teaserFile?.name || activeDeal?.teaserFile || null) :
        modal.emailType === 'nda'    ? (ndaFile?.name    || activeDeal?.ndaFile    || null) :
        modal.emailType === 'cim'    ? (cimFile?.name    || activeDeal?.cimFile    || null) : null;
      const buyer = modal.buyerIndex !== undefined ? buyers[modal.buyerIndex] : undefined;
      const resolved = resolveTemplate(modal.emailType, buyer?.name);
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={boxStyle} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>{icons[modal.emailType]}</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{labels[modal.emailType]} Email</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>Preview of what buyers will receive</div>
                </div>
              </div>
              <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: '1rem', border: `1px solid ${COLORS.border}` }}>
              <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>From:</strong> {company.name} &lt;deals@ardentadvisory.com&gt;</div>
              {buyer && <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>To:</strong> {buyer.name} &lt;{buyer.email}&gt;</div>}
              <div style={{ fontSize: 12, color: COLORS.text }}><strong>Subject:</strong> {resolved.subject}</div>
            </div>
            <div style={{ background: COLORS.white, borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, fontSize: 13, color: COLORS.text, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1rem' }}>
              {resolved.body}
            </div>
            {attachmentFile && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>📎</span><span>{attachmentFile}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setModal(null)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Close</button>
            </div>
          </div>
        </div>
      );
    }

    if (modal.type === 'send_confirm') {
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 16px' }}>📤</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Send teaser to {modal.count} buyers?</div>
            <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
              This will send the teaser email and attachment to all {modal.count} buyers via Zoho. This cannot be undone.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => setModal(null)} disabled={sendingTeaser} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: sendingTeaser ? 'not-allowed' : 'pointer', color: COLORS.text, fontWeight: 500, opacity: sendingTeaser ? 0.5 : 1 }}>Cancel</button>
              <button onClick={sendTeaser} disabled={sendingTeaser} style={{ background: COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: sendingTeaser ? 'not-allowed' : 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, opacity: sendingTeaser ? 0.85 : 1 }}>
                {sendingTeaser && <Spinner light />}
                {sendingTeaser ? 'Sending…' : 'Yes, Send Now'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (modal.type === 'send_success') {
      return (
        <div style={overlayStyle}>
          <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 16px' }}>✅</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Teasers sent!</div>
            <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
              {modal.count} teaser email{modal.count > 1 ? 's were' : ' was'} sent via Zoho. Track responses in the next step.
            </div>
            <button onClick={() => { setModal(null); setStep(3); }} style={{ background: COLORS.green, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 24px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
              Go to NDA Tracking →
            </button>
          </div>
        </div>
      );
    }

    if (modal.type === 'send_error') {
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 16px' }}>❌</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#991b1b', marginBottom: 8 }}>Failed to send emails</div>
            <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
              Could not connect to Zoho. Check your credentials in settings and try again.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>Close</button>
              <button onClick={() => setModal({ type: 'send_confirm', count: teaserSelected.size })} style={{ background: COLORS.red, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Retry</button>
            </div>
          </div>
        </div>
      );
    }

    if (modal.type === 'email_templates') {
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 16px' }}>✉️</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Edit Email Templates</div>
            <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
              Email templates are managed in Settings. Changes apply to all deals.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>Cancel</button>
              <a href="/settings?tab=templates" style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600, textDecoration: 'none' }}>
                Go to Settings →
              </a>
            </div>
          </div>
        </div>
      );
    }

    if (modal.type === 'compose') {
      const { emailType, buyerIndex } = modal;
      const buyer = buyers[buyerIndex];
      const emailLabels: Record<string, string> = {
        teaser: 'Teaser Outreach', nda: 'NDA Request', cim: 'CIM Delivery',
        thankyou: 'Thank You', followup: 'Follow-Up',
      };
      const stdFileName =
        emailType === 'teaser' ? (teaserFile?.name || activeDeal?.teaserFile || '') :
        emailType === 'nda'    ? (ndaFile?.name    || activeDeal?.ndaFile    || '') :
        emailType === 'cim'    ? (cimFile?.name    || activeDeal?.cimFile    || '') : '';
      const composeInputId = 'compose-extra-file';
      return (
        <div style={overlayStyle} onClick={() => { if (!composeSending) setModal(null); }}>
          <div style={{ ...boxStyle, maxWidth: 600 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Compose — {emailLabels[emailType]}</div>
                {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>To: {buyer.name} &lt;{buyer.email}&gt;</div>}
              </div>
              <button onClick={() => setModal(null)} disabled={composeSending} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8 }}>✕</button>
            </div>

            <div style={{ marginBottom: '0.75rem' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Subject</label>
              <input value={composeSubject} onChange={e => setComposeSubject(e.target.value)}
                style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' }} />
            </div>

            <div style={{ marginBottom: '0.75rem' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Body</label>
              <textarea value={composeBody} onChange={e => setComposeBody(e.target.value)} rows={10}
                style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', resize: 'vertical', lineHeight: 1.7, color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' }} />
            </div>

            {stdFileName && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '8px 12px', marginBottom: '0.75rem', fontSize: 12, color: '#166534', display: 'flex', alignItems: 'center', gap: 6 }}>
                📎 <strong>Standard:</strong> {stdFileName}
              </div>
            )}

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Additional attachment <span style={{ color: COLORS.muted, fontWeight: 400 }}>(optional)</span></label>
              <div onClick={() => document.getElementById(composeInputId)?.click()}
                style={{ border: `2px dashed ${composeExtraFile ? COLORS.green : '#cbd5e1'}`, borderRadius: 8, padding: '10px 14px', cursor: 'pointer', background: composeExtraFile ? '#f0fdf4' : '#fafafa', display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: composeExtraFile ? '#166534' : COLORS.muted }}>
                <span>{composeExtraFile ? '✅' : '📎'}</span>
                <span>{composeExtraFile ? composeExtraFile.name : 'Click to attach a file (PDF, DOC, etc.)'}</span>
                {composeExtraFile && <button onClick={e => { e.stopPropagation(); setComposeExtraFile(null); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 14 }}>✕</button>}
                <input id={composeInputId} type="file" style={{ display: 'none' }}
                  onChange={e => { const f = e.target.files?.[0]; if (f) setComposeExtraFile(f); e.target.value = ''; }} />
              </div>
            </div>

            {!buyer?.zohoRecordId && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: '0.75rem', fontSize: 12, color: '#991b1b' }}>
                ⚠️ This buyer is not linked to a CRM record — email cannot be sent via Zoho.
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setModal(null)} disabled={composeSending}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: composeSending ? 0.5 : 1 }}>Cancel</button>
              <button onClick={sendCompose} disabled={composeSending || !buyer?.zohoRecordId}
                style={{ background: buyer?.zohoRecordId ? COLORS.accent : '#94a3b8', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: buyer?.zohoRecordId && !composeSending ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', gap: 8 }}>
                {composeSending && <Spinner light />}
                {composeSending ? 'Sending…' : `Send to ${buyer?.name ?? 'buyer'}`}
              </button>
            </div>
          </div>
        </div>
      );
    }


    if (modal.type === 'redline_confirm') {
      const { buyerIndex, decision } = modal;
      const buyer = buyers[buyerIndex];
      const templateKey = decision === 'accept' ? 'redline_accept' : 'redline_decline';
      const resolved = resolveTemplate(templateKey, buyer?.name);
      const replySubject = buyer?.lastReplySubject
        ? (buyer.lastReplySubject.startsWith('Re:') ? buyer.lastReplySubject : `Re: ${buyer.lastReplySubject}`)
        : `Re: NDA — ${dealName}`;
      const isSending = redlineConfirmSending;
      const accentColor = decision === 'accept' ? COLORS.green : COLORS.red;
      const handleSend = async () => {
        setRedlineConfirmSending(true);
        setModal(null);
        await replyToRedline(buyerIndex, decision);
        setRedlineConfirmSending(false);
      };
      return (
        <div style={overlayStyle} onClick={() => { if (!isSending) setModal(null); }}>
          <div style={{ ...boxStyle, maxWidth: 580 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: decision === 'accept' ? '#f0fdf4' : '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>{decision === 'accept' ? '✅' : '❌'}</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{decision === 'accept' ? 'Accept' : 'Decline'} Redlines</div>
                  {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>Reply to {buyer.name} &lt;{buyer.email}&gt;</div>}
                </div>
              </div>
              <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: '1rem', border: `1px solid ${COLORS.border}` }}>
              <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>From:</strong> {company.name}</div>
              {buyer && <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>To:</strong> {buyer.name} &lt;{buyer.email}&gt;</div>}
              <div style={{ fontSize: 12, color: COLORS.text }}><strong>Subject:</strong> {replySubject}</div>
            </div>
            <div style={{ background: COLORS.white, borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, fontSize: 13, color: COLORS.text, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1.25rem', maxHeight: 260, overflowY: 'auto' }}>
              {resolved.body}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setModal(null)} disabled={isSending} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: isSending ? 0.5 : 1 }}>Cancel</button>
              <button onClick={handleSend} disabled={isSending} style={{ background: accentColor, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: isSending ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isSending ? 0.8 : 1 }}>
                {isSending && <Spinner light />}
                {isSending ? 'Sending…' : `Send ${decision === 'accept' ? 'Acceptance' : 'Declination'}`}
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (modal.type === 'resend_all_confirm') {
      const noReplyBuyerList = buyers.filter(b => !b.replyType && b.teaserStatus === 'sent');
      const { subject, body } = resolveTemplate('teaser');
      const previewSubject = `Follow-Up: ${subject}`;
      return (
        <div style={overlayStyle} onClick={() => { if (!resendingAll) setModal(null); }}>
          <div style={{ ...boxStyle, maxWidth: 580 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>↩</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Resend Teaser to {noReplyBuyerList.length} buyer{noReplyBuyerList.length !== 1 ? 's' : ''}</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>Buyers who haven't replied yet</div>
                </div>
              </div>
              <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: '1rem', border: `1px solid ${COLORS.border}` }}>
              <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>From:</strong> {company.name}</div>
              <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>To:</strong> {noReplyBuyerList.map(b => b.name).join(', ')}</div>
              <div style={{ fontSize: 12, color: COLORS.text }}><strong>Subject:</strong> {previewSubject}</div>
            </div>
            <div style={{ background: COLORS.white, borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, fontSize: 13, color: COLORS.text, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1rem', maxHeight: 220, overflowY: 'auto' }}>
              {body}
            </div>
            <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 12px', marginBottom: '1.25rem', fontSize: 12, color: '#92400e' }}>
              ℹ️ [Buyer Name] and [Signature] will be substituted individually for each recipient.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setModal(null)} disabled={resendingAll} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: resendingAll ? 0.5 : 1 }}>Cancel</button>
              <button onClick={() => { setModal(null); resendTeaserAll(); }} disabled={resendingAll} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: resendingAll ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                {resendingAll && <Spinner light />}
                {resendingAll ? 'Sending…' : `Send to ${noReplyBuyerList.length} Buyer${noReplyBuyerList.length !== 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  const Navbar = () => (
    <div style={{
      background: `linear-gradient(135deg, ${COLORS.navy} 0%, ${COLORS.navyLight} 100%)`,
      padding: '0 1.75rem',
      display: 'flex',
      alignItems: 'center',
      height: 58,
      gap: 8,
      position: 'sticky',
      top: 0,
      zIndex: 99,
      borderBottom: '1px solid rgba(255,255,255,0.06)',
      boxShadow: '0 2px 20px rgba(10,31,61,0.3)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginRight: 12 }}>
        <img src="/logo.png" alt="AAG" style={{ width: 30, height: 30, borderRadius: 6, objectFit: 'contain' }} />
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 14, letterSpacing: 0.4, lineHeight: 1.2 }}>Ardent Advisory</div>
          <div style={{ color: '#6b8cba', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>CIM Pipeline</div>
        </div>
      </div>

      <div style={{ width: 1, height: 28, background: 'rgba(255,255,255,0.1)', margin: '0 8px' }} />

      {view === 'deal' ? (
        <>
          <NavBtn label="← Deals" onClick={() => setView('dashboard')} />
          <span style={{ color: '#6b8cba', fontSize: 12 }}>/ {dealName || 'New Deal'}</span>
        </>
      ) : (
        <NavBtn label="All Deals" onClick={() => setView('dashboard')} />
      )}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: zohoConnected ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
          borderRadius: 6, padding: '5px 10px',
          border: `1px solid ${zohoConnected ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
        }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: zohoConnected ? COLORS.green : COLORS.red }} />
          <span style={{ fontSize: 11, color: zohoConnected ? '#6ee7b7' : '#fca5a5', fontWeight: 500 }}>
            {zohoConnected ? 'Zoho Live' : 'Zoho Offline'}
          </span>
        </div>

        <NavBtn label="👤 Contacts" onClick={() => window.location.href = '/contacts'} />
        <NavBtn label="📅 Weekly Review" onClick={() => window.location.href = '/review'} />
        <NavBtn label="⚙ Settings" onClick={() => window.location.href = '/settings'} />
        <NavBtn label="+ New Deal" onClick={openNewDeal} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8, paddingLeft: 12, borderLeft: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ width: 30, height: 30, borderRadius: 6, background: COLORS.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 700 }}>E</div>
          <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
        </div>
      </div>
    </div>
  );

  // ── DASHBOARD ──
  if (view === 'dashboard') {
    const totalDeals = deals.length;
    const activeDeals = deals.filter(d => d.stage !== 'complete').length;
    const totalBuyers = deals.reduce((a, d) => a + d.buyers.length, 0);
    const totalCims = deals.reduce((a, d) => a + d.buyers.filter(b => b.cimStatus === 'sent').length, 0);

    return (
      <main style={{ minHeight: '100vh', background: COLORS.bg, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
        <Navbar />
        {ModalOverlay()}

        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' }}>

          {/* Header */}
          <div style={{ marginBottom: '2rem' }}>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: COLORS.navy, margin: '0 0 4px', letterSpacing: -0.5 }}>Deal Dashboard</h1>
            <p style={{ fontSize: 13, color: COLORS.muted, margin: 0 }}>Manage all active CIM pipelines · {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
          </div>

          {/* Stats row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: '2rem' }}>
            {[
              { label: 'Total Deals', value: totalDeals, icon: '📂', color: COLORS.navy, bg: '#e8eef7', border: '#c7d4e8' },
              { label: 'Active Deals', value: activeDeals, icon: '🔄', color: '#1d4ed8', bg: '#dbeafe', border: '#bfdbfe' },
              { label: 'Total Buyers', value: totalBuyers, icon: '👥', color: '#6d28d9', bg: '#ede9fe', border: '#ddd6fe' },
              { label: 'CIMs Delivered', value: totalCims, icon: '✅', color: '#065f46', bg: '#d1fae5', border: '#a7f3d0' },
            ].map(s => (
              <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 12, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: 'rgba(255,255,255,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>{s.icon}</div>
                <div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: s.color, marginTop: 3, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.8 }}>{s.label}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Deals grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
            {deals.map(deal => {
              const cfg = stageConfig[deal.stage];
              const cimsSent = deal.buyers.filter(b => b.cimStatus === 'sent').length;


              return (
                <div key={deal.id}
                  className="deal-card"
                  style={{
                    background: COLORS.white,
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 14,
                    padding: '1.25rem',
                    cursor: 'pointer',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
                    position: 'relative',
                    overflow: 'hidden',
                  }}>

                  {/* Top accent line */}
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: deal.color || cfg.color, borderRadius: '14px 14px 0 0', opacity: 0.7 }} />

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, marginTop: 4 }}>
                    <div style={{ width: 42, height: 42, borderRadius: 10, background: deal.logo ? '#fff' : deal.emoji ? '#f1f5f9' : cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0, overflow: 'hidden', border: deal.logo ? `1px solid ${COLORS.border}` : 'none' }}>
                      {deal.logo
                        ? <img src={deal.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : deal.emoji || deal.name[0]}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.navy, lineHeight: 1.2 }}>{deal.name}</div>
                      <div style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>{deal.createdAt} · {deal.buyers.length} buyers</div>
                    </div>
                  </div>

                  {/* Buyer stats */}
                  <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
                    {deal.buyers.length === 0 && <span style={{ fontSize: 11, color: COLORS.muted }}>No buyers added yet</span>}
                    {cimsSent > 0 && <span style={{ fontSize: 11, background: '#ede9fe', color: '#5b21b6', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>📋 {cimsSent} CIM sent</span>}
                  </div>

                  {/* Action buttons */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => openExistingDeal(deal)}
                      className="deal-open-btn"
                      style={{
                        flex: 1, fontSize: 12, padding: '8px', borderRadius: 8, cursor: 'pointer',
                        border: `1px solid ${COLORS.navy}`, background: 'transparent',
                        color: COLORS.navy, fontWeight: 600, transition: 'all 0.15s ease',
                      }}>
                      Open Deal
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); deleteDeal(deal.id); }}
                      className="deal-delete-btn"
                      style={{
                        fontSize: 12, padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                        border: '1px solid #fecaca', background: 'transparent',
                        color: '#dc2626', transition: 'all 0.15s ease',
                      }}>
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}

            {/* New deal card */}
            <div
              onClick={openNewDeal}
              className="new-deal-card"
              style={{
                background: COLORS.white,
                border: '2px dashed #cbd5e1',
                borderRadius: 14, padding: '1.25rem',
                cursor: 'pointer',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                minHeight: 180, gap: 10,
              }}>
              <div className="new-deal-icon" style={{ width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, transition: 'all 0.2s' }}>+</div>
              <div className="new-deal-label" style={{ fontSize: 13, fontWeight: 600, color: COLORS.muted }}>New Deal</div>
              <div style={{ fontSize: 11, color: COLORS.muted, textAlign: 'center', lineHeight: 1.5 }}>Start a new CIM pipeline</div>
            </div>
          </div>
        </div>

        <Toast />
        <style>{`
          * { box-sizing: border-box; }
          body { margin: 0; }
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </main>
    );
  }

  // ── DEAL VIEW ──
  return (
    <main style={{ minHeight: '100vh', background: COLORS.bg, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      <Navbar />
      {ModalOverlay()}
      <div style={{ maxWidth: 1140, margin: '0 auto', padding: '2rem 1.5rem' }}>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: COLORS.navy, margin: '0 0 4px', letterSpacing: -0.3 }}>{dealName || 'New Deal'}</h1>
            <p style={{ fontSize: 13, color: COLORS.muted, margin: 0 }}>Follow the steps below to manage your deal pipeline</p>
          </div>
          <button onClick={saveDeal} style={{ background: COLORS.white, color: COLORS.navy, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', fontWeight: 600, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            💾 Save & Exit
          </button>
        </div>

        {/* Steps */}
        <div style={{ display: 'flex', gap: 4, marginBottom: '1.75rem', alignItems: 'flex-end' }}>
          {steps.map((s, i) => {
            const active = i === step;
            const done = i < step;
            return (
              <div key={i} onClick={() => setStep(i)} style={{
                flex: 1, textAlign: 'center',
                padding: active ? '16px 6px 12px' : '10px 6px',
                cursor: 'pointer', fontSize: active ? 13 : 11, fontWeight: active ? 700 : 400,
                background: active ? COLORS.navy : done ? '#f0fdf4' : COLORS.white,
                color: active ? '#fff' : done ? '#065f46' : COLORS.muted,
                borderRadius: '10px 10px 0 0',
                border: `1px solid ${active ? COLORS.navy : done ? '#bbf7d0' : COLORS.border}`,
                borderBottom: active ? 'none' : `1px solid ${COLORS.border}`,
                boxShadow: active ? '0 -4px 12px rgba(10,31,61,0.12)' : 'none',
                transition: 'all 0.2s', userSelect: 'none',
              }}>
                <div style={{ fontSize: active ? 20 : 14, marginBottom: 3 }}>{done ? '✓' : ['📁', '👥', '📤', '🤝', '📊'][i]}</div>
                {s}
              </div>
            );
          })}
        </div>

        {/* Step panels */}
        <div style={{ background: COLORS.white, border: `1px solid ${COLORS.border}`, borderRadius: '0 12px 12px 12px', padding: '1.5rem', boxShadow: '0 2px 12px rgba(10,31,61,0.06)' }}>

          {/* Step 0 — Upload */}
          {step === 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📁</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Upload Documents</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>Upload your Teaser, NDA, and full CIM</div>
                </div>
              </div>

              {/* Deal name */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: COLORS.red }}>*</span></label>
                <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
                  style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
              </div>

              {/* Customization row: color + icon */}
              <div style={{ display: 'flex', gap: 16, marginBottom: '1rem', flexWrap: 'wrap' }}>
                {/* Color swatches */}
                <div style={{ flex: 1, minWidth: 200 }}>
                  <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Card color</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {['#2563eb','#7c3aed','#059669','#0891b2','#d97706','#dc2626','#db2777','#475569','#0a1f3d'].map(c => (
                      <button key={c} onClick={() => setDealColor(dealColor === c ? '' : c)}
                        style={{ width: 26, height: 26, borderRadius: '50%', background: c, border: 'none', cursor: 'pointer', flexShrink: 0,
                          outline: dealColor === c ? `2px solid ${c}` : 'none', outlineOffset: 2, boxShadow: dealColor === c ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : 'none' }} />
                    ))}
                  </div>
                </div>

                {/* Emoji / logo */}
                <div style={{ flex: 1, minWidth: 200 }}>
                  <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal icon</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {/* Preview */}
                    {(dealEmoji || dealLogo) && (
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: dealLogo ? '#fff' : '#f1f5f9', border: `1px solid ${COLORS.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, overflow: 'hidden', flexShrink: 0 }}>
                        {dealLogo ? <img src={dealLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : dealEmoji}
                      </div>
                    )}
                    <input
                      value={dealEmoji}
                      onChange={e => {
                        const val = e.target.value;
                        if (!val) { setDealEmoji(''); setDealLogo(''); return; }
                        const segs = [...new Intl.Segmenter().segment(val)];
                        setDealEmoji(segs[segs.length - 1]?.segment ?? '');
                        setDealLogo('');
                      }}
                      placeholder="🏭 emoji"
                      style={{ width: 80, fontSize: 13, padding: '6px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text, textAlign: 'center' }}
                    />
                    <span style={{ fontSize: 11, color: COLORS.muted }}>or</span>
                    <button onClick={() => document.getElementById('logo-input')?.click()}
                      style={{ fontSize: 11, padding: '6px 10px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: '#fafafa', color: COLORS.text, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      {dealLogo ? '✅ Image set' : '📷 Upload image'}
                    </button>
                    <input id="logo-input" type="file" accept="image/*" style={{ display: 'none' }}
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = ev => { setDealLogo(ev.target?.result as string); setDealEmoji(''); };
                        reader.readAsDataURL(f);
                        e.target.value = '';
                      }} />
                    {(dealEmoji || dealLogo) && (
                      <button onClick={() => { setDealEmoji(''); setDealLogo(''); }}
                        style={{ fontSize: 11, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}>✕</button>
                    )}
                  </div>
                </div>
              </div>

              {/* Compact file rows */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Documents <span style={{ color: COLORS.red }}>*</span></label>
                {[
                  { label: 'Teaser CIM', sublabel: 'initial outreach', id: 'teaser-input', file: teaserFile, setter: setTeaserFile, icon: '📄', existing: activeDeal?.teaserFile },
                  { label: 'NDA Template', sublabel: 'interested buyers', id: 'nda-input', file: ndaFile, setter: setNdaFile, icon: '🤝', existing: activeDeal?.ndaFile },
                  { label: 'Full CIM', sublabel: 'post-NDA', id: 'cim-input', file: cimFile, setter: setCimFile, icon: '📋', existing: activeDeal?.cimFile },
                ].map(doc => (
                  <div key={doc.id} onClick={() => document.getElementById(doc.id)?.click()}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', marginBottom: 6, borderRadius: 8,
                      border: `1px dashed ${doc.file ? COLORS.green : doc.existing ? '#f59e0b' : '#cbd5e1'}`,
                      background: doc.file ? '#f0fdf4' : doc.existing ? '#fffbeb' : '#fafafa',
                      cursor: 'pointer', transition: 'all 0.15s' }}>
                    <span style={{ fontSize: 14 }}>{doc.file ? '✅' : doc.existing ? '📎' : doc.icon}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.navy, flexShrink: 0 }}>{doc.label}</span>
                    <span style={{ fontSize: 11, color: COLORS.muted, flexShrink: 0 }}>· {doc.sublabel}</span>
                    <span style={{ fontSize: 11, flex: 1, textAlign: 'right', color: doc.file ? '#166534' : doc.existing ? '#92400e' : '#94a3b8', fontWeight: doc.file || doc.existing ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {doc.file ? doc.file.name : doc.existing ? doc.existing : 'click to attach'}
                    </span>
                    <input id={doc.id} type="file" accept=".pdf,.doc,.docx" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; if (f) doc.setter(f); e.target.value = ''; }} />
                  </div>
                ))}
              </div>

              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 12px', marginBottom: '1.25rem', fontSize: 11, color: '#92400e' }}>
                🔒 Documents are only sent when you explicitly trigger it
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={() => setStep(1)} disabled={!dealName || (!teaserFile && !activeDeal?.teaserFile) || (!cimFile && !activeDeal?.cimFile) || (!ndaFile && !activeDeal?.ndaFile)}
                  style={{ background: dealName && (teaserFile || activeDeal?.teaserFile) && (cimFile || activeDeal?.cimFile) && (ndaFile || activeDeal?.ndaFile) ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                  Add Buyers →
                </button>
              </div>
            </div>
          )}

          {/* Step 1 — Add Buyers */}
          {step === 1 && (() => {
            const addSelected = () => {
              const toAdd = crmContacts
                .filter(c => crmSelected.has(c.email) && c.email)
                .filter(c => !buyers.some(b => b.email === c.email))
                .map(c => ({ name: c.name, email: c.email, company: c.company, teaserStatus: 'pending' as const, ndaStatus: 'none' as const, cimStatus: 'none' as const, zohoRecordId: c.id, zohoModule: c.module }));
              setBuyers(prev => [...prev, ...toAdd]);
              setCrmSelected(new Set());
            };
            const handleCrmSearch = (val: string) => {
              setCrmSearch(val);
              if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current);
              crmDebounceRef.current = setTimeout(() => loadCrmContacts(1, val, false), 400);
            };
            const toggleSelect = (email: string) => {
              setCrmSelected(prev => { const next = new Set(prev); next.has(email) ? next.delete(email) : next.add(email); return next; });
            };
            return (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>👥</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Add Buyers</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>Search and select contacts from Zoho CRM</div>
                  </div>
                </div>

                <input
                  value={crmSearch}
                  onChange={e => handleCrmSearch(e.target.value)}
                  placeholder="Search by name, email, or company…"
                  style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', marginBottom: '0.75rem', boxSizing: 'border-box', color: COLORS.text }}
                />

                <div ref={crmListRef} style={{ maxHeight: 280, overflowY: 'auto', border: `1px solid ${COLORS.border}`, borderRadius: 10, marginBottom: '0.75rem' }}>
                  {crmLoading && <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: COLORS.muted }}>Loading…</div>}
                  {!crmLoading && crmContacts.length === 0 && <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: COLORS.muted }}>No contacts found</div>}
                  {!crmLoading && crmContacts.map(c => {
                    const selected = crmSelected.has(c.email);
                    const already = buyers.some(b => b.email === c.email);
                    return (
                      <div key={c.id}
                        onClick={() => !already && toggleSelect(c.email)}
                        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderBottom: `1px solid #f8fafc`, background: selected ? '#eff6ff' : '#fff', cursor: already ? 'not-allowed' : 'pointer', opacity: already ? 0.5 : 1 }}>
                        <input type="checkbox" checked={selected} readOnly disabled={already} style={{ width: 15, height: 15, accentColor: COLORS.accent, flexShrink: 0 }} />
                        <div style={{ width: 30, height: 30, borderRadius: 7, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy }}>{c.name}{already && <span style={{ fontSize: 11, color: COLORS.muted, fontWeight: 400, marginLeft: 6 }}>(already added)</span>}</div>
                          <div style={{ fontSize: 11, color: COLORS.muted }}>{c.company}{c.company && c.email && ' · '}{c.email}</div>
                        </div>
                      </div>
                    );
                  })}
                  {!crmLoading && crmHasMore && (
                    <div style={{ padding: '10px', textAlign: 'center' }}>
                      <button onClick={() => loadCrmContacts(crmPage + 1, crmSearch, true)} style={{ fontSize: 12, padding: '6px 16px', borderRadius: 7, border: `1px solid ${COLORS.border}`, background: '#fff', color: COLORS.navy, cursor: 'pointer' }}>Load more</button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                  <span style={{ fontSize: 12, color: COLORS.muted }}>{crmSelected.size > 0 ? `${crmSelected.size} selected` : 'No contacts selected'}</span>
                  <button onClick={addSelected} disabled={crmSelected.size === 0} style={{ background: crmSelected.size > 0 ? COLORS.accent : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: crmSelected.size > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                    Add {crmSelected.size > 0 ? crmSelected.size : ''} Selected
                  </button>
                </div>

                {buyers.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: '1.25rem' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.muted, marginBottom: 2 }}>Added ({buyers.length})</div>
                    {buyers.map((b, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 10, padding: '10px 14px', border: `1px solid ${COLORS.border}` }}>
                        <div style={{ width: 34, height: 34, borderRadius: 8, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy }}>{b.name}</div>
                          <div style={{ fontSize: 11, color: COLORS.muted }}>{b.company} · {b.email}</div>
                        </div>
                        <button onClick={async () => {
                          if (b.id) await fetch(`/api/buyers/${b.id}`, { method: 'DELETE' });
                          setBuyers(buyers.filter((_, j) => j !== i));
                        }} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 16 }}>✕</button>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button onClick={() => setStep(0)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                  <button onClick={() => setStep(2)} disabled={buyers.length === 0}
                    style={{ background: buyers.length > 0 ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                    Review & Send →
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Step 2 — Send Teaser */}
          {step === 2 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📤</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Send Teaser</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>Select buyers and send via Zoho ({buyers.length} total)</div>
                  </div>
                </div>
                <button onClick={() => setModal({ type: 'email_preview', emailType: 'teaser' })}
                  style={{ fontSize: 12, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.navy, fontWeight: 500 }}>
                  👁 Preview Email
                </button>
              </div>
              {!zohoConnected && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>⚠️</span><span>Zoho not connected — emails won't send until credentials are configured in Settings.</span>
                </div>
              )}
              <div style={{ background: quotaToday >= 90 ? '#fef3c7' : '#f0fdf4', border: `1px solid ${quotaToday >= 90 ? '#fcd34d' : '#bbf7d0'}`, borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: quotaToday >= 90 ? '#92400e' : '#166534', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>{quotaToday >= 90 ? '⚠️' : '📊'} <strong>{quotaToday} / 100</strong> emails sent today via Zoho</span>
                {teaserSelected.size + quotaToday > 100 && <span style={{ fontWeight: 600 }}>Sending {teaserSelected.size} would exceed the daily limit</span>}
              </div>
              <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, marginBottom: '1rem' }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>Email summary</div>
                <div style={{ fontSize: 12, color: COLORS.text, lineHeight: 1.8 }}>
                  <div><strong>Subject:</strong> {resolveTemplate('teaser').subject}</div>
                  <div><strong>Attachment:</strong> 📎 {teaserFile?.name || activeDeal?.teaserFile}</div>
                  <div><strong>Recipients:</strong> {teaserSelected.size} of {buyers.length} buyers selected</div>
                </div>
              </div>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#166534', lineHeight: 1.8 }}>
                <strong>After sending:</strong><br />
                👀 Buyer interested → NDA sent for review<br />
                ❌ Not interested → Thank-you email sent automatically
              </div>
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.text }}>Select recipients:</div>
                  <button
                    onClick={() => {
                      if (teaserSelected.size === buyers.length) {
                        setTeaserSelected(new Set());
                      } else {
                        setTeaserSelected(new Set(buyers.map(b => b.email)));
                      }
                    }}
                    style={{ fontSize: 11, padding: '3px 10px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.navy, fontWeight: 600 }}>
                    {teaserSelected.size === buyers.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                {buyers.map((b, i) => {
                  const checked = teaserSelected.has(b.email);
                  return (
                    <div key={i}
                      onClick={() => {
                        setTeaserSelected(prev => {
                          const next = new Set(prev);
                          if (next.has(b.email)) next.delete(b.email); else next.add(b.email);
                          return next;
                        });
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: COLORS.text, padding: '7px 10px', borderRadius: 8, marginBottom: 2, cursor: 'pointer', background: checked ? '#eff6ff' : '#f8fafc', border: `1px solid ${checked ? '#bfdbfe' : COLORS.border}` }}>
                      <input type="checkbox" checked={checked} readOnly style={{ width: 14, height: 14, accentColor: COLORS.accent, flexShrink: 0, cursor: 'pointer' }} />
                      <div style={{ width: 26, height: 26, borderRadius: 6, background: checked ? COLORS.accent : '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontWeight: 600 }}>{b.name}</span>
                        {b.company && <span style={{ color: COLORS.muted, marginLeft: 6 }}>{b.company}</span>}
                        <div style={{ fontSize: 11, color: COLORS.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.email}</div>
                      </div>
                      <button onClick={e => { e.stopPropagation(); openCompose('teaser', i); }}
                        style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.muted, flexShrink: 0 }}>Edit & Send</button>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button onClick={() => setStep(1)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button
                  onClick={() => teaserSelected.size > 0 && setModal({ type: 'send_confirm', count: teaserSelected.size })}
                  disabled={teaserSelected.size === 0}
                  style={{ background: teaserSelected.size === 0 ? '#94a3b8' : COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: teaserSelected.size === 0 ? 'not-allowed' : 'pointer', fontWeight: 600 }}>
                  Send Teaser to {teaserSelected.size} Buyer{teaserSelected.size !== 1 ? 's' : ''} →
                </button>
              </div>
            </div>
          )}

          {/* Step 3 — NDA Tracking */}
          {step === 3 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🤝</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Response & NDA Tracking</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>Track buyer responses — emails trigger via Zoho</div>
                </div>
                <button onClick={syncReplies} disabled={isSyncing}
                  style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '7px 14px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text, cursor: isSyncing ? 'not-allowed' : 'pointer', opacity: isSyncing ? 0.6 : 1, fontWeight: 600 }}>
                  {isSyncing ? <><Spinner />Syncing…</> : '↩ Sync Replies'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr', gap: 14, alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                {([
                  { bucket: 'noReply'  as NdaBucket, label: 'Not Replied', color: '#92400e', bg: '#fef3c7', cardBg: '#fffbeb', cardBorder: '#fcd34d', avatarBg: '#92400e', dropBorder: '#f59e0b', buyers: noReplyBuyers, empty: 'All buyers have replied.' },
                  { bucket: 'signed'   as NdaBucket, label: 'NDA Signed',  color: '#065f46', bg: '#d1fae5', cardBg: '#f0fdf4', cardBorder: '#86efac', avatarBg: '#065f46', dropBorder: '#059669', buyers: signedBuyers,  empty: 'No signed NDAs yet.' },
                  { bucket: 'redlined' as NdaBucket, label: 'Redlined',    color: '#1e40af', bg: '#dbeafe', cardBg: '#eff6ff', cardBorder: '#bfdbfe', avatarBg: '#1e40af', dropBorder: '#3b82f6', buyers: redlinedBuyers, empty: 'No redlines received yet.' },
                  { bucket: 'declined' as NdaBucket, label: 'Declined',    color: '#991b1b', bg: '#fef2f2', cardBg: '#fff5f5', cardBorder: '#fecaca', avatarBg: '#991b1b', dropBorder: '#ef4444', buyers: declinedBuyers, empty: 'No declines yet.' },
                  { bucket: 'safebox'  as NdaBucket, label: '⚠ Safebox',  color: '#c2410c', bg: '#fff7ed', cardBg: '#fff7ed', cardBorder: '#fed7aa', avatarBg: '#c2410c', dropBorder: '#f97316', buyers: safeboxBuyers,  empty: 'No unclassified replies.' },
                ] as const).map(col => (
                  <div key={col.bucket}
                    style={{ minWidth: 0, borderRadius: 10, padding: 3, border: `2px ${dragOverBucket === col.bucket ? 'dashed' : 'solid'} ${dragOverBucket === col.bucket ? col.dropBorder : 'transparent'}`, transition: 'border-color 0.15s, background 0.15s', background: dragOverBucket === col.bucket ? `${col.cardBg}88` : 'transparent' }}
                    onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOverBucket !== col.bucket) setDragOverBucket(col.bucket); }}
                    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverBucket(null); }}
                    onDrop={e => {
                      e.preventDefault();
                      const drag = dragBuyerRef.current;
                      if (drag && drag.sourceBucket !== col.bucket) moveBuyer(drag.buyerId, col.bucket);
                      setDragOverBucket(null);
                    }}
                  >
                    <ColHeader text={col.label} count={col.buyers.length} color={col.color} bg={col.bg}
                      action={col.bucket === 'noReply' && col.buyers.length > 0 ? (
                        <button
                          onClick={() => {
                            if (!teaserFile) { showToast('Please re-attach the teaser file first — go back to Upload Docs.', false); return; }
                            setModal({ type: 'resend_all_confirm' });
                          }}
                          disabled={resendingAll}
                          style={{ width: '100%', fontSize: 11, padding: '6px 0', borderRadius: 8, cursor: resendingAll ? 'not-allowed' : 'pointer', border: 'none', background: COLORS.navy, color: '#fff', fontWeight: 600, opacity: resendingAll ? 0.6 : 1 }}>
                          {resendingAll ? 'Sending…' : `↩ Resend All (${col.buyers.length})`}
                        </button>
                      ) : undefined}
                    />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 440, overflowY: 'auto', paddingRight: 2 }}>
                      {col.buyers.length === 0
                        ? <NdaEmpty msg={col.empty} />
                        : col.buyers.map(({ b, i }) => (
                            <div key={i} style={{ flexShrink: 0 }}>
                              <BuyerCard b={b} i={i} bg={col.cardBg} border={col.cardBorder} avatarBg={col.avatarBg} bucket={col.bucket} />
                            </div>
                          ))
                      }
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button onClick={() => setStep(2)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => setStep(4)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
              </div>
            </div>
          )}

          {/* Step 4 — Summary */}
          {step === 4 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📊</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Deal Summary</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>{dealName} — full pipeline overview</div>
                </div>
              </div>

              {/* Stats — mirrors NDA tracking buckets */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 10, marginBottom: '1.25rem' }}>
                {[
                  { label: 'Total Buyers',   value: buyers.length,                                       bg: '#f8fafc', color: COLORS.navy },
                  { label: 'CIM Delivered',  value: buyers.filter(b => b.cimStatus === 'sent').length,   bg: '#ede9fe', color: '#5b21b6' },
                  { label: 'NDA Signed',     value: signedBuyers.length,                                 bg: '#d1fae5', color: '#065f46' },
                  { label: 'Redlined',       value: redlinedBuyers.length,                               bg: '#dbeafe', color: '#1e40af' },
                  { label: 'Declined',       value: declinedBuyers.length,                               bg: '#fef2f2', color: '#991b1b' },
                  { label: 'Awaiting Reply', value: noReplyBuyers.length,                                bg: '#fef3c7', color: '#92400e' },
                  { label: '⚠ Safebox',      value: safeboxBuyers.length,                                bg: '#fff7ed', color: '#c2410c' },
                ].map(s => (
                  <div key={s.label} style={{ background: s.bg, borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: s.color, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>

              {/* Buyer status list — same source as NDA tracking columns */}
              <div style={{ background: '#f8fafc', borderRadius: 10, border: `1px solid ${COLORS.border}`, marginBottom: '1.25rem', overflow: 'hidden' }}>
                <div style={{ fontSize: 11, color: COLORS.muted, padding: '10px 14px 6px', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600, borderBottom: `1px solid ${COLORS.border}` }}>Buyer status</div>
                {buyers.length === 0 && <div style={{ fontSize: 12, color: COLORS.muted, padding: '12px 14px' }}>No buyers added yet.</div>}
                {buyers.map((b, i) => {
                  const { icon, label, labelColor, labelBg } =
                    b.cimStatus === 'sent'                ? { icon: '📋', label: 'CIM Delivered',   labelColor: '#5b21b6', labelBg: '#ede9fe' } :
                    b.replyType === 'signed'              ? { icon: '✅', label: 'NDA Signed',       labelColor: '#065f46', labelBg: '#d1fae5' } :
                    b.replyType === 'redlined'            ? { icon: '✏️', label: 'Redlined',          labelColor: '#1e40af', labelBg: '#dbeafe' } :
                    b.replyType === 'declined'            ? { icon: '❌', label: 'Declined',           labelColor: '#991b1b', labelBg: '#fef2f2' } :
                    (b.lastReplyAt && !b.replyType)       ? { icon: '⚠️', label: 'Safebox',            labelColor: '#c2410c', labelBg: '#fff7ed' } :
                    b.teaserStatus === 'sent'             ? { icon: '📧', label: 'Awaiting Reply',    labelColor: '#92400e', labelBg: '#fef3c7' } :
                                                            { icon: '⏳', label: 'Pending',            labelColor: COLORS.muted, labelBg: '#f1f5f9' };
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: i < buyers.length - 1 ? `1px solid ${COLORS.border}` : 'none', background: COLORS.white }}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: labelBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>{icon}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.navy }}>{b.name}</div>
                        <div style={{ fontSize: 11, color: COLORS.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.company} · {b.email}</div>
                      </div>
                      <span style={{ fontSize: 10, background: labelBg, color: labelColor, padding: '3px 10px', borderRadius: 20, fontWeight: 700, flexShrink: 0 }}>{label}</span>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button onClick={() => setStep(3)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={saveDeal} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Save & Back to Dashboard</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Toast />
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        button:active { transform: scale(0.97); }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </main>
  );
}