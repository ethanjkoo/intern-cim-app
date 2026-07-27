'use client';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useTemplates } from './context/TemplatesContext';
import { COLORS } from './lib/colors';
import { mapBuyer, sendViaZoho } from './lib/clientApi';
import { mapPool } from './lib/syncHelpers';
import { postActivity } from './lib/activityClient';
import { navGuard } from './lib/navGuard';
import Spinner from './components/Spinner';
import BuyerCard, { ColHeader, NdaEmpty } from './components/BuyerCard';
import ModalOverlay, { type ModalCtx } from './components/ModalOverlay';
import DealSetupStep from './components/DealSetupStep';
import SendTeaserStep from './components/SendTeaserStep';
import DealSummaryStep from './components/DealSummaryStep';
import AddBuyersStep from './components/AddBuyersStep';
import ManualTrackingTable from './components/ManualTrackingTable';
import type { Buyer, Deal, CrmContact, NdaBucket, Modal } from './types';
import type { Templates } from './lib/defaultSettings';

const KANBAN_COLS: {
  bucket: NdaBucket; label: string; color: string; bg: string;
  cardBg: string; cardBorder: string; avatarBg: string; dropBorder: string; empty: string;
}[] = [
  { bucket: 'noReply',  label: 'Not Replied', color: '#92400e', bg: '#fef3c7', cardBg: '#fffbeb', cardBorder: '#fcd34d', avatarBg: '#92400e', dropBorder: '#f59e0b', empty: 'All buyers have replied.' },
  { bucket: 'cimSent',  label: 'CIM Sent',    color: '#0e7490', bg: '#cffafe', cardBg: '#ecfeff', cardBorder: '#a5f3fc', avatarBg: '#0e7490', dropBorder: '#06b6d4', empty: 'No CIMs sent yet.' },
  { bucket: 'signed',   label: 'NDA Signed',  color: '#065f46', bg: '#d1fae5', cardBg: '#f0fdf4', cardBorder: '#86efac', avatarBg: '#065f46', dropBorder: '#059669', empty: 'No signed NDAs yet.' },
  { bucket: 'redlined', label: 'Redlined',    color: '#1e40af', bg: '#dbeafe', cardBg: '#eff6ff', cardBorder: '#bfdbfe', avatarBg: '#1e40af', dropBorder: '#3b82f6', empty: 'No redlines received yet.' },
  { bucket: 'declined', label: 'Declined',    color: '#991b1b', bg: '#fef2f2', cardBg: '#fff5f5', cardBorder: '#fecaca', avatarBg: '#991b1b', dropBorder: '#ef4444', empty: 'No declines yet.' },
  { bucket: 'safebox',  label: '⚠ Safebox',  color: '#c2410c', bg: '#fff7ed', cardBg: '#fff7ed', cardBorder: '#fed7aa', avatarBg: '#c2410c', dropBorder: '#f97316', empty: 'No unclassified replies.' },
];

type ToastState = { msg: string; tone: 'ok' | 'err' | 'info' } | null;

// Bulk teaser sends each upload the attachments and hit Zoho — cap how many
// run at once so a 50-buyer deal doesn't fire 50 concurrent uploads.
const SEND_CONCURRENCY = 4;

// Hoisted out of Home so it isn't redeclared as a new component identity on every
// render (which forced React to unmount/remount it each time).
function Toast({ toast }: { toast: ToastState }) {
  if (!toast) return null;
  const TONE = {
    ok:   { bg: '#064e3b', border: '#065f46', icon: '✓ ' },
    err:  { bg: '#7f1d1d', border: '#991b1b', icon: '✗ ' },
    info: { bg: '#1e3a6e', border: '#2c4f8f', icon: '↻ ' },
  }[toast.tone];
  return (
    <div style={{
      position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)',
      background: TONE.bg,
      color: '#fff', borderRadius: 10, padding: '11px 22px',
      fontSize: 13, fontWeight: 500, zIndex: 3000,
      boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
      maxWidth: 460, textAlign: 'center', lineHeight: 1.5,
      border: `1px solid ${TONE.border}`,
    }}>
      {TONE.icon}{toast.msg}
    </div>
  );
}

export default function Home() {
  const [view, setView] = useState<'dashboard' | 'deal'>('dashboard');
  const [modal, setModal] = useState<Modal>(null);
  const [zohoConnected, setZohoConnected] = useState(false);
  const [quotaToday, setQuotaToday] = useState(0);
  const [sendingTeaser, setSendingTeaser] = useState(false);
  const [teaserSelected, setTeaserSelected] = useState<Set<string>>(new Set());
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [resendingAll, setResendingAll] = useState(false);
  const [movingBuyer, setMovingBuyer] = useState<number | null>(null);
  const [dragOverBucket, setDragOverBucket] = useState<NdaBucket | null>(null);
  const [draggingBuyerId, setDraggingBuyerId] = useState<number | null>(null);
  const dragBuyerRef = useRef<{ buyerId: number; sourceBucket: NdaBucket } | null>(null);
  const [redlineConfirmSending, setRedlineConfirmSending] = useState(false);
  const [redlineSubject, setRedlineSubject] = useState('');
  const [redlineBody, setRedlineBody] = useState('');
  const [redlineFile, setRedlineFile] = useState<File | null>(null);
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeExtraFile, setComposeExtraFile] = useState<File | null>(null);
  const [composeSending, setComposeSending] = useState(false);
  const [draftTemplates, setDraftTemplates] = useState<Record<string, { subject: string; body: string }>>({});
  const [crmAppending, setCrmAppending] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' | 'info' } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Lazy init — `useRef(new Intl.Segmenter())` would construct (and discard) a
  // segmenter on every render since the argument is always evaluated.
  const segmenterRef = useRef<Intl.Segmenter | null>(null);
  if (!segmenterRef.current) segmenterRef.current = new Intl.Segmenter();

  const [deals, setDeals] = useState<Deal[]>([]);
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);

  const activeDealRef = useRef<Deal | null>(null);
  activeDealRef.current = activeDeal; // kept for use in non-reactive callbacks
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

  const [crmContacts, setCrmContacts] = useState<CrmContact[]>([]);
  const [crmSearch, setCrmSearch] = useState('');
  const [crmPage, setCrmPage] = useState(1);
  const [crmHasMore, setCrmHasMore] = useState(false);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmSelected, setCrmSelected] = useState<Map<string, CrmContact>>(new Map());
  const crmDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const crmListRef = useRef<HTMLDivElement>(null);

  const [dealMode, setDealMode] = useState<'automatic' | 'manual' | 'hybrid'>('automatic');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreviewRows, setImportPreviewRows] = useState<{ name: string; email: string; company: string }[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [trackingSearch, setTrackingSearch] = useState('');

  const [buyerSource, setBuyerSource] = useState<'crm' | 'import'>('crm');

  // Server rows win, but never drop buyers that only exist locally (added but not
  // yet saved) — a DB refetch racing an unsaved addition must not silently delete it.
  const mergeUnsavedBuyers = (server: Buyer[], prev: Buyer[]): Buyer[] => {
    const serverEmails = new Set(server.map(b => b.email));
    return [...server, ...prev.filter(b => !b.id && !serverEmails.has(b.email))];
  };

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
        mode: ((d.mode as string) === 'manual' ? 'manual' : (d.mode as string) === 'hybrid' ? 'hybrid' : 'automatic') as Deal['mode'],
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
    if (new URLSearchParams(window.location.search).get('new') === 'true') {
      window.history.replaceState({}, '', '/');
      setModal({ type: 'deal_mode_select' });
    }
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current);
      navGuard.isDirty = () => false;
    };
  }, []);

  // Let the Sidebar warn before navigating away from an unsaved new deal.
  useEffect(() => {
    navGuard.isDirty = () =>
      view === 'deal' && !activeDeal?.id && (dealName.trim() !== '' || buyers.length > 0);
  }, [view, activeDeal?.id, dealName, buyers.length]);

  useEffect(() => {
    if (step === 1) {
      setCrmSearch(''); setCrmSelected(new Map()); setBuyerSource('crm');
      loadCrmContacts(1, '', false);
    }
    // Reload buyers from server whenever the tracking step is active and a deal ID is known.
    // activeDeal?.id is in the dep array so this re-fires if the deal is created async
    // (new-deal flow: setActiveDeal resolves after setStep, so the ref would be stale).
    const isTracking = (step === 3 && dealMode === 'automatic') || (step === 2 && dealMode === 'hybrid');
    const dealId = activeDeal?.id;
    if (isTracking && dealId) {
      fetch(`/api/deals/${dealId}`)
        .then(r => r.json())
        .then(data => {
          if (data.deal?.buyers) {
            const server = (data.deal.buyers as Record<string, unknown>[]).map(mapBuyer);
            setBuyers(prev => mergeUnsavedBuyers(server, prev));
          }
        })
        .catch(() => {});
    }
  }, [step, dealMode, activeDeal?.id]);

  const loadCrmContacts = async (pageNum: number, searchStr: string, append: boolean) => {
    const savedScrollTop = append ? (crmListRef.current?.scrollTop ?? 0) : 0;
    if (append) setCrmAppending(true); else setCrmLoading(true);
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
      if (append) setCrmAppending(false); else setCrmLoading(false);
    }
  };

  const ensureSaved = async (): Promise<{ dealId: number; currentBuyers: Buyer[] }> => {
    const stageMap: Record<number, Deal['stage']> = dealMode === 'automatic'
      ? { 0: 'upload', 1: 'upload', 2: 'outreach', 3: 'nda', 4: 'complete' }
      : { 0: 'upload', 1: 'upload', 2: 'nda', 3: 'complete' };
    const currentStage = stageMap[step];

    if (activeDeal && activeDeal.id > 0) {
      const [dealRes, updatedBuyers] = await Promise.all([
        fetch(`/api/deals/${activeDeal.id}`, {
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
            mode: dealMode,
          }),
        }),
        Promise.all(buyers.map(async (buyer) => {
        if (!buyer.id) {
          const br = await fetch('/api/buyers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dealId: activeDeal.id, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
          });
          if (!br.ok) throw new Error(`Failed to save buyer ${buyer.email}`);
          const bd = await br.json();
          return { ...buyer, id: bd.buyer.id } as Buyer;
        }
        return buyer;
      })),
      ]);
      if (!dealRes.ok) throw new Error('Failed to save the deal');
      const idMap = new Map(updatedBuyers.map(b => [b.email, b.id]));
      setBuyers(prev => prev.map(b => !b.id && idMap.has(b.email) ? { ...b, id: idMap.get(b.email) } : b));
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
          mode: dealMode,
        }),
      });
      if (!res.ok) throw new Error('Failed to create the deal');
      const data = await res.json();
      const newId: number = data.deal.id;
      const savedBuyers = await Promise.all(buyers.map(async (buyer) => {
        const br = await fetch('/api/buyers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dealId: newId, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
        });
        if (!br.ok) throw new Error(`Failed to save buyer ${buyer.email}`);
        const bd = await br.json();
        return { ...buyer, id: bd.buyer.id } as Buyer;
      }));
      const newDeal: Deal = {
        id: newId, name: dealName || 'Untitled Deal',
        teaserFile: teaserFile?.name || '', cimFile: cimFile?.name || '', ndaFile: ndaFile?.name || '',
        stage: currentStage,
        createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        color: dealColor, emoji: dealEmoji, logo: dealLogo,
        mode: dealMode,
        buyers: savedBuyers,
      };
      setActiveDeal(newDeal);
      const savedIdMap = new Map(savedBuyers.map(b => [b.email, b.id]));
      setBuyers(prev => prev.map(b => !b.id && savedIdMap.has(b.email) ? { ...b, id: savedIdMap.get(b.email) } : b));
      return { dealId: newId, currentBuyers: savedBuyers };
    }
  };

  const parseImportFile = async (file: File) => {
    setImportError(null);
    setImportPreviewRows([]);
    try {
      // CSV goes through the same xlsx parser as spreadsheets — the old
      // hand-rolled split(',') broke on quoted fields like "Smith, John".
      const XLSX = await import('xlsx');
      const wb = file.name.toLowerCase().endsWith('.csv')
        ? XLSX.read(await file.text(), { type: 'string' })
        : XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (data.length === 0) throw new Error('No data found in the file');
      const keys = Object.keys(data[0]);
      const findKey = (candidates: string[]) => keys.find(k => candidates.some(c => k.toLowerCase().includes(c))) ?? '';
      const nameKey = findKey(['name', 'full name', 'full_name', 'contact', 'first']);
      const emailKey = findKey(['email']);
      const companyKey = findKey(['company', 'firm', 'account', 'organization']);
      if (!emailKey) throw new Error('Could not find an email column');
      const parsed = data
        .map(r => ({ name: nameKey ? String(r[nameKey] ?? '').trim() : '', email: String(r[emailKey] ?? '').trim(), company: companyKey ? String(r[companyKey] ?? '').trim() : '' }))
        .filter(r => r.email.includes('@'));
      if (parsed.length === 0) throw new Error('No valid email addresses found');
      setImportPreviewRows(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse file');
    }
  };

  const confirmImport = () => {
    const toAdd = importPreviewRows
      .filter(r => !buyers.some(b => b.email === r.email))
      .map(r => ({ name: r.name || r.email, email: r.email, company: r.company, teaserStatus: 'pending' as const, ndaStatus: 'none' as const, cimStatus: 'none' as const }));
    setBuyers(prev => [...prev, ...toAdd]);
    setImportPreviewRows([]);
    setImportFile(null);
  };

  // useCallback so the buyer-mutation callbacks below can list it as a dep
  // without being recreated (and re-rendering every card) each render.
  const showToast = useCallback((msg: string, ok: boolean | 'info') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ msg, tone: ok === 'info' ? 'info' : ok ? 'ok' : 'err' });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Shared PUT for buyer mutations. Local state only updates after the server
  // accepts the change, and every failure surfaces a toast — a rejected write
  // must never look like success (the manual-mode Signed checkbox once no-oped
  // silently for exactly this reason).
  const putBuyer = useCallback(async (buyerId: number, body: Record<string, unknown>): Promise<boolean> => {
    try {
      const res = await fetch(`/api/buyers/${buyerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Failed to update buyer — try again', false);
        return false;
      }
      return true;
    } catch {
      showToast('Failed to update buyer — check your connection and try again', false);
      return false;
    }
  }, [showToast]);

  // DELETE counterpart of putBuyer, shared with the Add Buyers and manual
  // tracking tables so their removals also surface failures.
  const deleteBuyer = useCallback(async (buyerId: number): Promise<boolean> => {
    try {
      const res = await fetch(`/api/buyers/${buyerId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Failed to remove buyer — try again', false);
        return false;
      }
      return true;
    } catch {
      showToast('Failed to remove buyer — check your connection and try again', false);
      return false;
    }
  }, [showToast]);

  const updateBuyerField = async (buyerId: number, field: string, value: string) => {
    const oldBuyer = buyers.find(b => b.id === buyerId);
    if (!(await putBuyer(buyerId, { [field]: value }))) return;
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, [field]: value } : b));
    const dealId = activeDeal?.id;
    if (dealId) {
      const action =
        (field === 'ndaStatus' && value === 'nda_signed') ? 'nda_signed' :
        (field === 'ndaStatus' && value === 'declined')   ? 'nda_declined' :
        (field === 'cimStatus' && value === 'sent')       ? 'cim_sent' :
        field === 'teaserStatus'                           ? 'teaser_status_changed' :
        field === 'ndaStatus'                              ? 'nda_status_changed' :
        field === 'cimStatus'                              ? 'cim_status_changed' : null;
      if (action) {
        const from = oldBuyer ? (oldBuyer as Record<string, unknown>)[field] as string | undefined : undefined;
        postActivity(dealId, buyerId, action, JSON.stringify({ from: from ?? '', to: value }));
      }
    }
  };

  const updateBuyerFields = async (buyerId: number, fields: Partial<Pick<Buyer, 'teaserStatus' | 'ndaStatus' | 'cimStatus'>>) => {
    if (!(await putBuyer(buyerId, fields))) return;
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, ...fields } : b));
  };

  const steps = dealMode === 'automatic'
    ? ['Upload Docs', 'Add Buyers', 'Send Teaser', 'Tracking', 'Summary']
    : ['Deal Setup', 'Add Buyers', 'Tracking', 'Summary'];
  const stageConfig: Record<string, { label: string; color: string; bg: string; icon: string }> = {
    upload:   { label: 'Upload',   color: '#92400e', bg: '#fef3c7', icon: 'UP' },
    outreach: { label: 'Outreach', color: '#1e40af', bg: '#dbeafe', icon: 'OUT' },
    nda:      { label: 'NDA',      color: '#5b21b6', bg: '#ede9fe', icon: 'NDA' },
    complete: { label: 'Complete', color: '#065f46', bg: '#d1fae5', icon: 'DONE' },
  };

  const { noReplyBuyers, signedBuyers, cimSentBuyers, redlinedBuyers, declinedBuyers, safeboxBuyers } = useMemo(() => {
    const withIdx = buyers.map((b, i) => ({ b, i }));
    const isHybrid = dealMode === 'hybrid';
    return {
      noReplyBuyers:  withIdx.filter(({ b }) => !b.replyType && !b.lastReplyAt && (isHybrid || b.teaserStatus === 'sent')),
      safeboxBuyers:  withIdx.filter(({ b }) => !b.replyType && !!b.lastReplyAt),
      signedBuyers:   withIdx.filter(({ b }) => b.replyType === 'signed' && b.cimStatus !== 'sent'),
      cimSentBuyers:  withIdx.filter(({ b }) => b.replyType === 'signed' && b.cimStatus === 'sent'),
      redlinedBuyers: withIdx.filter(({ b }) => b.replyType === 'redlined'),
      declinedBuyers: withIdx.filter(({ b }) => b.replyType === 'declined'),
    };
  }, [buyers, dealMode]);

  // Automatic mode: buyers added but not yet sent the teaser belong to no reply
  // bucket, which made them invisible on the board — they looked unsaved. Show
  // them at the top of Not Replied; the card offers "Send Teaser" instead of
  // Resend, and Resend All still targets only teaser-sent buyers (noReplyBuyers).
  const pendingUnsent = useMemo(() =>
    dealMode === 'automatic'
      ? buyers.map((b, i) => ({ b, i })).filter(({ b }) => !b.replyType && !b.lastReplyAt && b.teaserStatus !== 'sent')
      : [],
    [buyers, dealMode]);

  const bucketBuyers: Record<NdaBucket, { b: Buyer; i: number }[]> = {
    noReply: [...pendingUnsent, ...noReplyBuyers], cimSent: cimSentBuyers, signed: signedBuyers,
    redlined: redlinedBuyers, declined: declinedBuyers, safebox: safeboxBuyers,
  };

  const handleStepClick = async (i: number) => {
    const trackingStep = dealMode === 'automatic' ? 3 : 2;
    // Navigating to tracking (or beyond) with unsaved buyers and an existing deal:
    // save first — the tracking useEffect refetches from the DB and would overwrite
    // local state, silently dropping them. This must apply from ANY current step
    // (previously it only guarded step 1, so Add Buyers → Send Teaser → Tracking
    // wiped freshly added buyers).
    if (i >= trackingStep && activeDeal?.id && buyers.some(b => !b.id)) {
      try {
        await ensureSaved();
      } catch {
        // Don't advance: the tracking step refetches from the DB and would
        // silently drop the buyers that just failed to save.
        showToast('Failed to save buyers — check your connection and try again', false);
        return;
      }
    }
    setStep(i);
  };

  const openNewDeal = () => {
    setView('dashboard');
    setActiveDeal(null); setStep(0); setDealName('');
    setDealColor(''); setDealEmoji(''); setDealLogo('');
    setTeaserFile(null); setCimFile(null); setNdaFile(null); setBuyers([]);
    setImportFile(null); setImportPreviewRows([]); setImportError(null);
    setDraftTemplates({});
    setModal({ type: 'deal_mode_select' });
  };

  // The sidebar "New Deal" button fires this when already on the dashboard,
  // so it behaves like the dashboard's own button instead of refreshing the page.
  useEffect(() => {
    window.addEventListener('open-new-deal', openNewDeal);
    return () => window.removeEventListener('open-new-deal', openNewDeal);
  }, []);

  const selectDealMode = (mode: 'automatic' | 'manual' | 'hybrid') => {
    setDealMode(mode);
    setModal(null);
    setView('deal');
  };

  const openExistingDeal = (deal: Deal) => {
    setActiveDeal(deal); setDealName(deal.name); setBuyers(deal.buyers);
    setDealColor(deal.color || ''); setDealEmoji(deal.emoji || ''); setDealLogo(deal.logo || '');
    setTeaserFile(null); setCimFile(null); setNdaFile(null);
    const mode = deal.mode ?? 'automatic';
    setDealMode(mode);
    const stageMap: Record<string, number> = mode === 'automatic'
      ? { upload: 0, outreach: 2, nda: 3, complete: 4 }
      : { upload: 0, nda: 2, complete: 3 };
    setStep(stageMap[deal.stage] || 0);
    setView('deal');
  };

  const saveDeal = async () => {
    try {
      await ensureSaved();
    } catch {
      showToast('Failed to save the deal — check your connection and try again', false);
      return; // stay on the deal so nothing is lost
    }
    setView('dashboard');
    await loadDeals();
  };

  const moveBuyer = useCallback(async (buyerId: number, target: NdaBucket, pin = true) => {
    const buyer = buyers.find(b => b.id === buyerId);
    if (!buyer) return;
    const prevBucket: string = buyer.replyType
      ? (buyer.cimStatus === 'sent' ? 'cimSent' : buyer.replyType)
      : (buyer.lastReplyAt ? 'safebox' : 'noReply');
    const replyType =
      target === 'signed'   ? 'signed'   :
      target === 'cimSent'  ? 'signed'   :
      target === 'redlined' ? 'redlined' :
      target === 'declined' ? 'declined' : '';
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    // A manual move means the reply has been looked at — clear the "Reply" tag
    // so it can't survive the move (e.g. safebox → noReply left it stuck on).
    const body: Record<string, unknown> = { replyType, pinned: pin ? 1 : 0, hasNewReply: false };
    if (target === 'cimSent') body.cimStatus = 'sent';
    else if (target === 'signed') body.cimStatus = 'none';
    if (target === 'noReply') body.lastReplyAt = '';
    else if (target === 'safebox' && !buyer.lastReplyAt) body.lastReplyAt = now;
    // Only reflect the move locally once the server accepted it — otherwise the
    // card would visually change columns and snap back on the next refetch.
    if (await putBuyer(buyerId, body)) {
      if (activeDeal?.id) {
        postActivity(activeDeal.id, buyerId, 'buyer_moved', JSON.stringify({ from: prevBucket, to: target }));
      }
      setBuyers(prev => prev.map(b => {
        if (b.id !== buyerId) return b;
        return {
          ...b,
          replyType: replyType as Buyer['replyType'],
          cimStatus: target === 'cimSent' ? 'sent' : target === 'signed' ? 'none' : b.cimStatus,
          lastReplyAt: target === 'noReply' ? '' : (target === 'safebox' && !b.lastReplyAt ? now : b.lastReplyAt),
          pinned: pin,
          hasNewReply: false,
        };
      }));
    }
    setMovingBuyer(null);
    setDraggingBuyerId(null);
  }, [buyers, activeDeal?.id, putBuyer]);

  const dismissNewReply = useCallback(async (buyerId: number) => {
    if (!(await putBuyer(buyerId, { hasNewReply: false }))) return;
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, hasNewReply: false } : b));
  }, [putBuyer]);

  const unpinBuyer = useCallback(async (buyerId: number) => {
    if (!(await putBuyer(buyerId, { pinned: 0 }))) { setMovingBuyer(null); return; }
    if (activeDeal?.id) {
      postActivity(activeDeal.id, buyerId, 'buyer_unpinned', '');
    }
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, pinned: false } : b));
    setMovingBuyer(null);
  }, [activeDeal?.id, putBuyer]);

  const syncReplies = async () => {
    if (!activeDeal?.id) { showToast('Save the deal first before syncing replies', false); return; }
    setIsSyncing(true);
    setSyncProgress(null);
    try {
      const res = await fetch(`/api/emails/sync?dealId=${activeDeal.id}`);

      // Validation / lock-conflict / auth failures come back as plain JSON.
      if (!(res.headers.get('content-type') || '').includes('ndjson')) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 409) { showToast('A sync is already running for this deal', 'info'); return; }
        throw new Error(data.error || 'Sync failed — check Zoho connection');
      }

      // NDJSON progress stream — one JSON event per line.
      let summary: { updated: number } | null = null;
      let streamErr: string | null = null;
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: { type: string; done?: number; total?: number; updated?: number; message?: string };
          try { ev = JSON.parse(line); } catch { continue; }
          if (ev.type === 'start')         setSyncProgress({ done: 0, total: ev.total ?? 0 });
          else if (ev.type === 'progress') setSyncProgress({ done: ev.done ?? 0, total: ev.total ?? 0 });
          else if (ev.type === 'done')     summary = { updated: ev.updated ?? 0 };
          else if (ev.type === 'error')    streamErr = ev.message ?? 'Sync failed';
        }
      }
      if (streamErr) throw new Error(streamErr);

      // Authoritative refresh — the stream events are progress only; the deal
      // fetch is the source of truth for the board.
      const dealRes = await fetch(`/api/deals/${activeDeal.id}`);
      const dealData = await dealRes.json();
      if (dealData.deal?.buyers) {
        const server = (dealData.deal.buyers as Record<string, unknown>[]).map(mapBuyer);
        setBuyers(prev => mergeUnsavedBuyers(server, prev));
      }

      const updated = summary?.updated ?? 0;
      showToast(
        updated > 0
          ? `${updated} buyer${updated > 1 ? 's' : ''} updated from replies`
          : "You're all caught up — no new replies yet",
        updated > 0 ? true : 'info',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync failed — check Zoho connection', false);
    } finally {
      setIsSyncing(false);
      setSyncProgress(null);
    }
  };

  const deleteDeal = async (id: number) => {
    if (!confirm('Delete this deal?')) return;
    if (id > 0) {
      try {
        const res = await fetch(`/api/deals/${id}`, { method: 'DELETE' });
        if (!res.ok) showToast('Failed to delete the deal — try again', false);
      } catch {
        showToast('Failed to delete the deal — check your connection and try again', false);
      }
    }
    await loadDeals();
  };

  const sendTeaser = async () => {
    if (!teaserFile) {
      showToast('Re-attach the Teaser CIM in Upload Docs before sending — the file is not loaded for this session.', false);
      return;
    }
    if (!ndaFile) {
      showToast('Re-attach the NDA in Upload Docs before sending — both files must be loaded to send the teaser.', false);
      return;
    }
    setSendingTeaser(true);

    let sendResults: boolean[] = [];
    try {
    const { dealId, currentBuyers } = await ensureSaved();
    const targetBuyers = currentBuyers.filter(b => teaserSelected.has(b.email));

    sendResults = await mapPool(targetBuyers, SEND_CONCURRENCY, async (buyer) => {
      const draft = draftTemplates[buyer.email];
      const { subject, body } = draft ?? resolveTemplate('teaser', buyer.name);
      try {
        const result = await sendViaZoho({ emailType: 'teaser', buyer, dealId, dealName, subject, body, files: [teaserFile, ndaFile] });
        if (result.success && buyer.id) {
          postActivity(dealId, buyer.id, 'teaser_sent', buyer.email);
          await fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teaserStatus: 'sent' }) });
        }
        return result.success;
      } catch {
        return false;
      }
    });

    const successCount = sendResults.filter(Boolean).length;
    const failCount = sendResults.length - successCount;

    const successEmails = new Set(targetBuyers.filter((_, i) => sendResults[i]).map(b => b.email));

    // Remove successfully sent buyers from the selection and clear their drafts
    setTeaserSelected(prev => {
      const next = new Set(prev);
      successEmails.forEach(email => next.delete(email));
      return next;
    });
    setDraftTemplates(prev => {
      const next = { ...prev };
      successEmails.forEach(email => delete next[email]);
      return next;
    });

    // Optimistically mark sent buyers immediately so tracking reflects them right away
    setBuyers(prev => prev.map(b => successEmails.has(b.email) ? { ...b, teaserStatus: 'sent' as const } : b));

    // Reload buyers from server to pick up any other fields, but preserve teaserStatus
    // for successfully sent buyers so the tracking view is never wrong
    if (dealId) {
      try {
        const dealRes = await fetch(`/api/deals/${dealId}`);
        const dealData = await dealRes.json();
        if (dealData.deal?.buyers) {
          setBuyers((dealData.deal.buyers as Record<string, unknown>[]).map(b => {
            const mapped = mapBuyer(b);
            return successEmails.has(mapped.email) ? { ...mapped, teaserStatus: 'sent' as const } : mapped;
          }));
        }
      } catch {}
    }

    if (failCount === 0) {
      setModal({ type: 'send_success', count: successCount });
    } else {
      setModal({ type: 'send_error' });
    }
    } catch {
      showToast('Failed to send — check your connection and try again', false);
    } finally {
      setSendingTeaser(false);
    }
  };

  const resolveTemplate = useCallback((type: keyof Templates, bName?: string) => {
    const t = templates[type];
    const replace = (s: string) => s
      .replaceAll('[Deal Name]', dealName || 'the deal')
      .replaceAll('[Buyer Name]', bName || '[Buyer Name]')
      .replaceAll('[Signature]', company.signature);
    return { subject: replace(t.subject), body: replace(t.body) };
  }, [templates, dealName, company]);

  const openResend = useCallback((i: number) => {
    const buyer = buyers[i];
    if (!buyer) return;
    const { subject, body } = resolveTemplate('teaser', buyer.name);
    setComposeSubject(`Follow-Up: ${subject}`);
    setComposeBody(body);
    setComposeExtraFile(null);
    setComposeSending(false);
    setModal({ type: 'compose', emailType: 'teaser', buyerIndex: i, fresh: true });
  }, [buyers, resolveTemplate]);

  const resendTeaserAll = async () => {
    if (!teaserFile) {
      showToast('Re-attach the Teaser CIM in Upload Docs before resending.', false);
      return;
    }
    if (!ndaFile) {
      showToast('Re-attach the NDA in Upload Docs before resending.', false);
      return;
    }
    const noReply = buyers.filter(b => !b.replyType && !b.lastReplyAt && b.teaserStatus === 'sent');
    if (noReply.length === 0) return;
    setResendingAll(true);
    const dealId = activeDeal?.id ?? 0;
    try {
      // Per-buyer try/catch so one network failure doesn't reject the whole
      // batch and hide the sends that succeeded.
      const resendResults = await mapPool(noReply, SEND_CONCURRENCY, async (buyer) => {
        try {
          const { subject, body } = resolveTemplate('teaser', buyer.name);
          const result = await sendViaZoho({ emailType: 'teaser', buyer, dealId, dealName, subject: `Follow-Up: ${subject}`, body, files: [teaserFile, ndaFile], fresh: true });
          if (result.success && buyer.id) {
            postActivity(dealId, buyer.id, 'teaser_resent', buyer.email);
          }
          return result.success;
        } catch {
          return false;
        }
      });
      const success = resendResults.filter(Boolean).length;
      const fail = resendResults.filter(r => !r).length;
      showToast(
        fail === 0 ? `Teaser resent to ${success} buyer${success !== 1 ? 's' : ''}` : `${success} sent, ${fail} failed`,
        fail === 0,
      );
    } finally {
      setResendingAll(false);
    }
  };

  const replyToRedline = async (buyerIndex: number, decision: 'accept' | 'decline') => {
    const buyer = buyers[buyerIndex];
    if (!buyer?.id) return;
    try {
      let fileBase64: string | undefined;
      let fileName: string | undefined;
      if (redlineFile) {
        const { fileToBase64 } = await import('./lib/clientApi');
        fileBase64 = await fileToBase64(redlineFile);
        fileName = redlineFile.name;
      }
      const res = await fetch('/api/emails/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerId: buyer.id,
          dealId: activeDeal?.id ?? 0,
          decision,
          subject: redlineSubject || undefined,
          body: redlineBody || undefined,
          fileBase64,
          fileName,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setRedlineFile(null);
        setModal(null);
        showToast(`Redlines ${decision === 'accept' ? 'accepted' : 'declined'} — reply sent to ${buyer.name}`, true);
        if (decision === 'accept' && buyer.id) moveBuyer(buyer.id, 'signed', false);
      } else {
        showToast(data.error || 'Failed to send reply', false);
      }
    } catch {
      showToast('Failed to send reply', false);
    }
  };

  const openEmailChain = useCallback((buyerIndex: number) => {
    setModal({ type: 'email_chain', buyerIndex });
  }, []);

  const openRedlineModal = useCallback((buyerIndex: number, decision: 'accept' | 'decline') => {
    const buyer = buyers[buyerIndex];
    const templateKey = decision === 'accept' ? 'redline_accept' : 'redline_decline';
    const { subject, body } = resolveTemplate(templateKey, buyer?.name);
    const replySubject = buyer?.lastReplySubject
      ? (buyer.lastReplySubject.startsWith('Re:') ? buyer.lastReplySubject : `Re: ${buyer.lastReplySubject}`)
      : subject;
    setRedlineSubject(replySubject);
    setRedlineBody(body);
    setRedlineFile(null);
    setModal({ type: 'redline_confirm', buyerIndex, decision });
  }, [buyers, resolveTemplate]);

  const openCompose = useCallback((emailType: keyof Templates, buyerIndex: number, editOnly?: boolean) => {
    const buyer = buyers[buyerIndex];
    const draft = editOnly ? draftTemplates[buyer?.email ?? ''] : null;
    const { subject, body } = draft ?? resolveTemplate(emailType, buyer?.name);
    const resolvedSubject =
      !draft && buyer?.lastReplySubject && ['thankyou', 'cim', 'followup'].includes(emailType)
        ? (buyer.lastReplySubject.startsWith('Re:') ? buyer.lastReplySubject : `Re: ${buyer.lastReplySubject}`)
        : subject;
    setComposeSubject(resolvedSubject);
    setComposeBody(body);
    setComposeExtraFile(null);
    setComposeSending(false);
    setModal({ type: 'compose', emailType, buyerIndex, editOnly });
  }, [buyers, draftTemplates, resolveTemplate]);

  const saveDraft = (subject: string, body: string, buyerIndex: number) => {
    const buyer = buyers[buyerIndex];
    if (!buyer) return;
    setDraftTemplates(prev => ({ ...prev, [buyer.email]: { subject, body } }));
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
    if (['teaser', 'nda', 'cim'].includes(emailType) && !stdFile) {
      showToast('Re-attach the file in Upload Docs before sending — it is not loaded for this session.', false);
      setComposeSending(false);
      return;
    }
    try {
    const result = await sendViaZoho({
      emailType, buyer, dealId, dealName,
      subject: composeSubject, body: composeBody,
      files: emailType === 'teaser' ? [stdFile, ndaFile, composeExtraFile] : [stdFile, composeExtraFile],
      fresh: modal.fresh ?? false,
    });
    if (result.success) {
      // Ensure the buyer is persisted so we can update their status
      let buyerId = buyer.id;
      if (!buyerId && activeDeal?.id) {
        try {
          const br = await fetch('/api/buyers', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dealId: activeDeal.id, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
          });
          const bd = await br.json();
          buyerId = bd.buyer?.id;
          if (buyerId) setBuyers(prev => prev.map((b, idx) => idx === buyerIndex ? { ...b, id: buyerId } : b));
        } catch { /* best effort */ }
      }
      if (buyerId) {
        const actionMap: Record<string, string> = {
          teaser: 'teaser_sent', cim: 'cim_sent', nda: 'nda_sent',
          thankyou: 'thankyou_sent', followup: 'followup_sent',
        };
        postActivity(dealId, buyerId, actionMap[emailType] ?? `${emailType}_sent`, buyer.email);
        const updates: Promise<unknown>[] = [];
        if (emailType === 'teaser') {
          updates.push(fetch(`/api/buyers/${buyerId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teaserStatus: 'sent' }) }));
          setBuyers(prev => prev.map((b, idx) => idx === buyerIndex ? { ...b, teaserStatus: 'sent' as const } : b));
        }
        if (emailType === 'cim') {
          updates.push(fetch(`/api/buyers/${buyerId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cimStatus: 'sent' }) }));
          setBuyers(prev => prev.map((b, idx) => idx === buyerIndex ? { ...b, cimStatus: 'sent' as const } : b));
        }
        await Promise.all(updates);
      }
      setModal(null);
      showToast(`Email sent to ${buyer.name}`, true);
    } else {
      showToast(result.error || 'Failed to send', false);
    }
    } catch {
      showToast('Failed to send — check your connection and try again', false);
    } finally {
      setComposeSending(false);
    }
  };

  const modalCtx: ModalCtx = {
    modal,
    setModal,
    buyers,
    dealName,
    company,
    teaserFile,
    ndaFile,
    cimFile,
    activeDeal,
    teaserSelected,
    sendingTeaser,
    onSendTeaser: sendTeaser,
    composeSending,
    composeSubject,
    composeBody,
    composeExtraFile,
    setComposeSubject,
    setComposeBody,
    setComposeExtraFile,
    onSendCompose: sendCompose,
    onSaveDraft: saveDraft,
    resendingAll,
    onResendTeaserAll: resendTeaserAll,
    redlineConfirmSending,
    setRedlineConfirmSending,
    redlineSubject,
    setRedlineSubject,
    redlineBody,
    setRedlineBody,
    redlineFile,
    setRedlineFile,
    onReplyToRedline: replyToRedline,
    onGoToNdaTracking: () => setStep(dealMode === 'automatic' ? 3 : 2),
    onSelectMode: selectDealMode,
    resolveTemplate,
    onTranscriptCountChange: (buyerId, count) => setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, transcriptCount: count } : b)),
  };

  // ── DASHBOARD ──
  if (view === 'dashboard') {
    const totalDeals = deals.length;
    const activeDeals = deals.filter(d => d.stage !== 'complete').length;
    const totalBuyers = deals.reduce((a, d) => a + d.buyers.length, 0);
    const totalCims = deals.reduce((a, d) => a + d.buyers.filter(b => b.cimStatus === 'sent').length, 0);

    return (
      <main style={{ minHeight: '100vh', background: COLORS.bg }}>
        <ModalOverlay ctx={modalCtx} />

        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' }}>

          <div style={{ marginBottom: '2rem' }}>
            <h1 style={{ fontSize: 30, fontWeight: 700, margin: '0 0 6px', color: '#0a1f3d' }}>Deal Dashboard</h1>
            <p style={{ fontSize: 13, color: COLORS.muted, margin: 0, fontWeight: 500 }}> {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: '2rem' }}>
            {[
              { label: 'Total Deals',    value: totalDeals,  color: COLORS.navy,  bg: '#e8eef7', border: '#c7d4e8' },
              { label: 'Active Deals',   value: activeDeals, color: '#1d4ed8',    bg: '#dbeafe', border: '#bfdbfe' },
              { label: 'Total Buyers',   value: totalBuyers, color: '#6d28d9',    bg: '#ede9fe', border: '#ddd6fe' },
              { label: 'CIMs Delivered', value: totalCims,   color: '#065f46',    bg: '#d1fae5', border: '#a7f3d0' },
            ].map(s => (
              <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 12, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: s.color, marginTop: 3, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.8 }}>{s.label}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
            {deals.map(deal => {
              const cfg = stageConfig[deal.stage];
              const cimsSent = deal.buyers.filter(b => b.cimStatus === 'sent').length;
              const hasMedia = !!(deal.emoji || deal.logo);
              return (
                <div key={deal.id} className="deal-card" style={{ background: COLORS.white, border: `1px solid ${COLORS.border}`, borderRadius: 14, cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', position: 'relative', overflow: 'hidden', display: 'flex' }}>

                  <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 4, background: deal.color || cfg.color, borderRadius: '14px 0 0 14px', opacity: 0.85 }} />

                  {/* Left content panel */}
                  <div style={{ flex: 1, padding: '14px', background: 'linear-gradient(to right, #ffffff 0%, #f8fafc 40%, #e2e8f0 100%)', minWidth: 0 }}>

                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.navy, lineHeight: 1.2, fontFamily: "var(--font-geist-sans), sans-serif" }}>{deal.name}</div>
                      <div style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>{deal.createdAt} · {deal.buyers.length} {deal.buyers.length === 1 ? 'buyer' : 'buyers'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                      {deal.buyers.length === 0 && <span style={{ fontSize: 11, color: COLORS.muted }}>No buyers added yet</span>}
                      {cimsSent > 0 && <span style={{ fontSize: 11, background: '#ede9fe', color: '#5b21b6', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>{cimsSent} CIM sent</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => openExistingDeal(deal)} className="deal-open-btn" style={{ flex: 1, fontSize: 12, padding: '8px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${COLORS.navy}`, background: 'transparent', color: COLORS.navy, fontWeight: 600, transition: 'all 0.15s ease' }}>
                        Open Deal
                      </button>
                      <button onClick={e => { e.stopPropagation(); deleteDeal(deal.id); }} className="deal-delete-btn" style={{ fontSize: 12, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', border: '1px solid #fecaca', background: 'transparent', color: '#dc2626', transition: 'all 0.15s ease', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M1 3.5h12M5 3.5V2.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1M5.5 6.5v4M8.5 6.5v4M2.5 3.5l.75 8a1 1 0 0 0 1 .93h5.5a1 1 0 0 0 1-.93l.75-8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Right media panel */}
                  {hasMedia && (
                    <div style={{ width: 90, flexShrink: 0, background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: 20 }}>
                      {deal.logo
                        ? <img src={deal.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : <span className="deal-emoji" style={{ fontSize: 100, lineHeight: 1, userSelect: 'none', filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.15))' }}>{deal.emoji}</span>
                      }
                    </div>
                  )}
                </div>
              );
            })}

            <div onClick={openNewDeal} className="new-deal-card" style={{ background: COLORS.white, border: '2px dashed #cbd5e1', borderRadius: 14, padding: '1.25rem', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 180, gap: 10 }}>
              <div className="new-deal-icon" style={{ width: 44, height: 44, borderRadius: 10, background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#475569', transition: 'all 0.2s' }}>+</div>
              <div className="new-deal-label" style={{ fontSize: 13, fontWeight: 600, color: COLORS.muted }}>New Deal</div>
              <div style={{ fontSize: 11, color: COLORS.muted, textAlign: 'center', lineHeight: 1.5 }}>Start a new CIM pipeline</div>
            </div>
          </div>
        </div>

        <Toast toast={toast} />
        <style>{`
          * { box-sizing: border-box; }
          body { margin: 0; }
          .deal-emoji { transition: transform 0.2s ease; display: inline-block; }
          .deal-card:hover .deal-emoji { transform: translateX(-6px); }
        `}</style>
      </main>
    );
  }

  // ── DEAL VIEW ──
  return (
    <main style={{ minHeight: '100vh', background: COLORS.bg }}>
      <ModalOverlay ctx={modalCtx} />
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '2rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.25rem', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 30, fontWeight: 700, margin: '0 0 10px', color: '#0a1f3d' }}>{dealName || 'New Deal'}</h1>
            {buyers.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { label: 'Buyers',   value: buyers.length,                                                      color: COLORS.navy,  bg: '#e8eef7' },
                  { label: 'Signed',   value: buyers.filter(b => b.replyType === 'signed' || b.ndaStatus === 'nda_signed').length, color: '#065f46', bg: '#d1fae5' },
                  { label: 'Declined', value: buyers.filter(b => b.ndaStatus === 'declined').length,              color: '#991b1b',     bg: '#fef2f2' },
                  { label: 'CIM',      value: buyers.filter(b => b.cimStatus === 'sent').length,                  color: '#5b21b6',     bg: '#ede9fe' },
                  { label: 'Pending',  value: buyers.filter(b => b.ndaStatus === 'none').length, color: '#92400e', bg: '#fef3c7' },
                ].filter(s => s.value > 0 || s.label === 'Buyers').map(s => (
                  <div key={s.label} style={{ background: s.bg, borderRadius: 8, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: s.color }}>{s.value}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: s.color, opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.5 }}>{s.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button onClick={saveDeal} style={{ background: COLORS.white, color: COLORS.navy, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', fontWeight: 600, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flexShrink: 0 }}>
            Save & Exit
          </button>
        </div>

        {/* Steps */}
        <div style={{ display: 'flex', gap: 4, marginBottom: '-1px', position: 'relative', zIndex: 1, alignItems: 'flex-end' }}>
          {steps.map((s, i) => {
            const active = i === step;
            return (
              <div key={i} onClick={() => handleStepClick(i)} style={{
                flex: 1, textAlign: 'center',
                padding: active ? '16px 6px 13px' : '10px 6px 13px',
                cursor: 'pointer', fontSize: 12, fontWeight: active ? 700 : 500,
                background: active ? COLORS.navy : COLORS.white,
                color: active ? '#fff' : COLORS.muted,
                borderRadius: '10px 10px 0 0',
                border: `1px solid ${active ? COLORS.navy : COLORS.border}`,
                borderBottom: active ? `1px solid ${COLORS.navy}` : `1px solid ${COLORS.border}`,
                boxShadow: active ? '0 -3px 10px rgba(10,31,61,0.1)' : 'none',
                transition: 'all 0.15s', userSelect: 'none',
              }}>
                {s}
              </div>
            );
          })}
        </div>

        <div style={{ background: COLORS.white, border: `1px solid ${COLORS.border}`, borderRadius: 12, padding: '1.5rem', boxShadow: '0 2px 12px rgba(10,31,61,0.06)' }}>

          {/* Step 0 — Upload Docs (automatic) or Deal Setup (manual) */}
          {step === 0 && (
            <DealSetupStep
              dealMode={dealMode}
              dealName={dealName} setDealName={setDealName}
              dealColor={dealColor} setDealColor={setDealColor}
              dealEmoji={dealEmoji} setDealEmoji={setDealEmoji}
              dealLogo={dealLogo} setDealLogo={setDealLogo}
              teaserFile={teaserFile} setTeaserFile={setTeaserFile}
              cimFile={cimFile} setCimFile={setCimFile}
              ndaFile={ndaFile} setNdaFile={setNdaFile}
              activeDeal={activeDeal}
              segmenterRef={segmenterRef}
              onNext={() => setStep(1)}
            />
          )}

          {/* Step 1 — Add Buyers */}
          {step === 1 && (
            <AddBuyersStep
              buyers={buyers}
              setBuyers={setBuyers}
              dealMode={dealMode}
              crmContacts={crmContacts} setCrmContacts={setCrmContacts}
              crmSearch={crmSearch} setCrmSearch={setCrmSearch}
              crmPage={crmPage}
              crmHasMore={crmHasMore} setCrmHasMore={setCrmHasMore}
              crmLoading={crmLoading}
              crmSelected={crmSelected} setCrmSelected={setCrmSelected}
              crmAppending={crmAppending}
              crmDebounceRef={crmDebounceRef} crmListRef={crmListRef}
              buyerSource={buyerSource} setBuyerSource={setBuyerSource}
              importFile={importFile} setImportFile={setImportFile}
              importPreviewRows={importPreviewRows} setImportPreviewRows={setImportPreviewRows}
              importError={importError} setImportError={setImportError}
              loadCrmContacts={loadCrmContacts}
              parseImportFile={parseImportFile}
              confirmImport={confirmImport}
              onBack={() => setStep(0)}
              onNext={dealMode === 'automatic' ? () => setStep(2) : async () => {
                try {
                  await ensureSaved();
                } catch {
                  showToast('Failed to save buyers — check your connection and try again', false);
                  return;
                }
                setStep(2);
              }}
              onDeleteBuyer={deleteBuyer}
            />
          )}

          {/* Step 2 — Send Teaser (automatic only) */}
          {step === 2 && dealMode === 'automatic' && (
            <SendTeaserStep
              buyers={buyers}
              teaserSelected={teaserSelected} setTeaserSelected={setTeaserSelected}
              draftTemplates={draftTemplates}
              zohoConnected={zohoConnected} quotaToday={quotaToday}
              activeDeal={activeDeal}
              teaserFile={teaserFile} ndaFile={ndaFile}
              resolveTemplate={resolveTemplate}
              openCompose={openCompose}
              setModal={setModal}
              onBack={() => setStep(1)}
            />
          )}

          {/* Step 3/2 — Tracking kanban (automatic and hybrid) */}
          {((step === 3 && dealMode === 'automatic') || (step === 2 && dealMode === 'hybrid')) && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Tracking</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>
                    {dealMode === 'automatic'
                      ? 'Track buyer responses'
                      : 'Sync replies — send emails directly with the deal name in the subject'}
                  </div>
                </div>
                <button onClick={syncReplies} disabled={isSyncing}
                  style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '7px 14px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text, cursor: isSyncing ? 'not-allowed' : 'pointer', opacity: isSyncing ? 0.6 : 1, fontWeight: 600 }}>
                  {isSyncing
                    ? <><Spinner />{syncProgress && syncProgress.total > 0 ? `Syncing ${syncProgress.done}/${syncProgress.total}…` : 'Syncing…'}</>
                    : '↩ Sync Replies'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr 1fr', gap: 14, alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                {KANBAN_COLS.map(col => {
                  const colBuyers = bucketBuyers[col.bucket];
                  return (
                    <div key={col.bucket}
                      style={{ minWidth: 0, borderRadius: 10, padding: 3, border: `2px ${dragOverBucket === col.bucket ? 'dashed' : 'solid'} ${dragOverBucket === col.bucket ? col.dropBorder : 'transparent'}`, transition: 'border-color 0.15s, background 0.15s', background: dragOverBucket === col.bucket ? `${col.cardBg}88` : 'transparent' }}
                      onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOverBucket !== col.bucket) setDragOverBucket(col.bucket); }}
                      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverBucket(null); }}
                      onDrop={e => { e.preventDefault(); const drag = dragBuyerRef.current; if (drag && drag.sourceBucket !== col.bucket) moveBuyer(drag.buyerId, col.bucket); setDragOverBucket(null); }}
                    >
                      <ColHeader text={col.label} count={colBuyers.length} color={col.color} bg={col.bg}
                        action={dealMode === 'automatic' && col.bucket === 'noReply' && noReplyBuyers.length > 0 ? (
                          <button onClick={() => { if (!teaserFile) { showToast('Re-attach the teaser file first — go back to Upload Docs.', false); return; } setModal({ type: 'resend_all_confirm' }); }}
                            disabled={resendingAll}
                            style={{ width: '100%', fontSize: 11, padding: '6px 0', borderRadius: 8, cursor: resendingAll ? 'not-allowed' : 'pointer', border: 'none', background: COLORS.navy, color: '#fff', fontWeight: 600, opacity: resendingAll ? 0.6 : 1 }}>
                            {resendingAll ? 'Sending…' : `↩ Resend All (${noReplyBuyers.length})`}
                          </button>
                        ) : undefined}
                      />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 440, overflowY: 'auto', paddingRight: 2 }}>
                        {colBuyers.length === 0
                          ? <NdaEmpty msg={col.empty} />
                          : colBuyers.map(({ b, i }) => (
                              <div key={i} style={{ flexShrink: 0 }}>
                                <BuyerCard b={b} i={i} bg={col.cardBg} border={col.cardBorder} avatarBg={col.avatarBg} bucket={col.bucket}
                                  draggingBuyerId={draggingBuyerId} movingBuyer={movingBuyer} dragBuyerRef={dragBuyerRef}
                                  onResend={openResend} onCompose={openCompose} onOpenRedlineModal={openRedlineModal}
                                  onViewEmailChain={openEmailChain}
                                  onMoveBuyer={moveBuyer} onUnpinBuyer={unpinBuyer}
                                  onSetMovingBuyer={setMovingBuyer} onSetDraggingBuyerId={setDraggingBuyerId} onSetDragOverBucket={setDragOverBucket}
                                  onDismissNewReply={dismissNewReply}
                                  hideEmailActions={dealMode === 'hybrid'}
                                />
                              </div>
                            ))
                        }
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button onClick={() => setStep(dealMode === 'automatic' ? 2 : 1)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => setStep(dealMode === 'automatic' ? 4 : 3)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
              </div>
            </div>
          )}

          {step === 2 && dealMode === 'manual' && (
            <ManualTrackingTable
              buyers={buyers}
              setBuyers={setBuyers}
              trackingSearch={trackingSearch}
              setTrackingSearch={setTrackingSearch}
              updateBuyerField={updateBuyerField}
              updateBuyerFields={updateBuyerFields}
              onDeleteBuyer={deleteBuyer}
              onBack={() => setStep(1)}
              onNext={() => setStep(3)}
            />
          )}

          {/* Step 3/4 — Summary */}
          {((step === 3 && (dealMode === 'manual' || dealMode === 'hybrid')) || (step === 4 && dealMode === 'automatic')) && (
            <DealSummaryStep
              buyers={buyers}
              dealName={dealName}
              signedBuyers={signedBuyers}
              cimSentBuyers={cimSentBuyers}
              redlinedBuyers={redlinedBuyers}
              declinedBuyers={declinedBuyers}
              noReplyBuyers={noReplyBuyers}
              safeboxBuyers={safeboxBuyers}
              onBack={() => setStep(dealMode === 'automatic' ? 3 : 2)}
              onSave={saveDeal}
              onViewTranscripts={(buyerIndex) => setModal({ type: 'transcripts', buyerIndex })}
            />
          )}
        </div>
      </div>

      <Toast toast={toast} />
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        button:active { transform: scale(0.97); }
      `}</style>
    </main>
  );
}
