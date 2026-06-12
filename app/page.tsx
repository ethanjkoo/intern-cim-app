'use client';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTemplates } from './context/TemplatesContext';
import { COLORS } from './lib/colors';
import { mapBuyer, sendViaZoho } from './lib/clientApi';
import { postActivity } from './lib/activityClient';
import Spinner from './components/Spinner';
import BuyerCard, { ColHeader, NdaEmpty } from './components/BuyerCard';
import ModalOverlay, { type ModalCtx } from './components/ModalOverlay';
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
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segmenterRef = useRef(new Intl.Segmenter());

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

  const [buyerSource, setBuyerSource] = useState<'crm' | 'campaign' | 'import'>('crm');
  const [campaignLists, setCampaignLists] = useState<{ listKey: string; name: string; subscriberCount: number }[]>([]);
  const [campaignListsLoading, setCampaignListsLoading] = useState(false);
  const [selectedCampaignKey, setSelectedCampaignKey] = useState('');
  const [campaignContactsLoading, setCampaignContactsLoading] = useState(false);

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
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current); };
  }, []);

  useEffect(() => {
    if (step === 1) {
      setCrmSearch(''); setCrmSelected(new Map()); setBuyerSource('crm'); setSelectedCampaignKey('');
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
        .then(data => { if (data.deal?.buyers) setBuyers((data.deal.buyers as Record<string, unknown>[]).map(mapBuyer)); })
        .catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const loadCampaignLists = async () => {
    setCampaignListsLoading(true);
    try {
      const res = await fetch('/zoho/campaigns');
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setCampaignLists(data.lists || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load campaign lists', false);
    } finally {
      setCampaignListsLoading(false);
    }
  };

  const loadCampaignContacts = async (listKey: string) => {
    setSelectedCampaignKey(listKey);
    setCrmContacts([]);
    setCrmHasMore(false);
    setCampaignContactsLoading(true);
    try {
      const res = await fetch(`/zoho/campaigns/${encodeURIComponent(listKey)}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setCrmContacts(data.contacts || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load campaign contacts', false);
    } finally {
      setCampaignContactsLoading(false);
    }
  };

  const ensureSaved = async (): Promise<{ dealId: number; currentBuyers: Buyer[] }> => {
    const stageMap: Record<number, Deal['stage']> = dealMode === 'automatic'
      ? { 0: 'upload', 1: 'upload', 2: 'outreach', 3: 'nda', 4: 'complete' }
      : { 0: 'upload', 1: 'upload', 2: 'nda', 3: 'complete' };
    const currentStage = stageMap[step];

    if (activeDeal && activeDeal.id > 0) {
      const [, updatedBuyers] = await Promise.all([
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
          const bd = await br.json();
          return { ...buyer, id: bd.buyer.id } as Buyer;
        }
        return buyer;
      })),
      ]);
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
    const fname = file.name.toLowerCase();
    try {
      if (fname.endsWith('.csv')) {
        const text = await file.text();
        const lines = text.trim().split(/\r?\n/);
        if (lines.length < 2) throw new Error('CSV needs a header row and at least one data row');
        const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, '').toLowerCase());
        const findIdx = (candidates: string[]) => headers.findIndex(h => candidates.some(c => h.includes(c)));
        const nameIdx = findIdx(['name', 'full_name', 'contact', 'first']);
        const emailIdx = findIdx(['email']);
        const companyIdx = findIdx(['company', 'firm', 'account', 'organization']);
        if (emailIdx === -1) throw new Error('Could not find an email column');
        const parsed = lines.slice(1)
          .map(line => {
            const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
            return { name: nameIdx >= 0 ? vals[nameIdx] || '' : '', email: vals[emailIdx] || '', company: companyIdx >= 0 ? vals[companyIdx] || '' : '' };
          })
          .filter(r => r.email.includes('@'));
        if (parsed.length === 0) throw new Error('No valid email addresses found');
        setImportPreviewRows(parsed);
      } else {
        const XLSX = await import('xlsx');
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
        if (data.length === 0) throw new Error('No data found in the spreadsheet');
        const keys = Object.keys(data[0]);
        const findKey = (candidates: string[]) => keys.find(k => candidates.some(c => k.toLowerCase().includes(c))) ?? '';
        const nameKey = findKey(['name', 'full name', 'full_name', 'contact', 'first']);
        const emailKey = findKey(['email']);
        const companyKey = findKey(['company', 'firm', 'account', 'organization']);
        if (!emailKey) throw new Error('Could not find an email column');
        const parsed = data
          .map(r => ({ name: nameKey ? String(r[nameKey] ?? '') : '', email: String(r[emailKey] ?? ''), company: companyKey ? String(r[companyKey] ?? '') : '' }))
          .filter(r => r.email.includes('@'));
        if (parsed.length === 0) throw new Error('No valid email addresses found');
        setImportPreviewRows(parsed);
      }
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

  const updateBuyerField = async (buyerId: number, field: string, value: string) => {
    const oldBuyer = buyers.find(b => b.id === buyerId);
    const res = await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    });
    if (!res.ok) return;
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, [field]: value } : b));
    const dealId = activeDeal?.id;
    if (dealId) {
      const action =
        (field === 'ndaStatus' && value === 'signed')   ? 'nda_signed' :
        (field === 'ndaStatus' && value === 'declined') ? 'nda_declined' :
        (field === 'cimStatus' && value === 'sent')     ? 'cim_sent' :
        field === 'teaserStatus'                         ? 'teaser_status_changed' :
        field === 'ndaStatus'                            ? 'nda_status_changed' :
        field === 'cimStatus'                            ? 'cim_status_changed' : null;
      if (action) {
        const from = oldBuyer ? (oldBuyer as Record<string, unknown>)[field] as string | undefined : undefined;
        postActivity(dealId, buyerId, action, JSON.stringify({ from: from ?? '', to: value }));
      }
    }
  };

  const updateBuyerFields = async (buyerId: number, fields: Partial<Pick<Buyer, 'teaserStatus' | 'ndaStatus' | 'cimStatus'>>) => {
    await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, ...fields } : b));
  };

  const showToast = (msg: string, ok: boolean) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ msg, ok });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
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

  const bucketBuyers: Record<NdaBucket, { b: Buyer; i: number }[]> = {
    noReply: noReplyBuyers, cimSent: cimSentBuyers, signed: signedBuyers,
    redlined: redlinedBuyers, declined: declinedBuyers, safebox: safeboxBuyers,
  };

  const handleStepClick = async (i: number) => {
    const trackingStep = dealMode === 'automatic' ? 3 : 2;
    // If jumping from Add Buyers to tracking (or beyond) with unsaved buyers and an existing deal,
    // save first — otherwise the tracking useEffect fetches from DB and overwrites local state.
    if (step === 1 && i >= trackingStep && activeDeal?.id && buyers.some(b => !b.id)) {
      await ensureSaved();
    }
    setStep(i);
  };

  const openNewDeal = () => {
    setActiveDeal(null); setStep(0); setDealName('');
    setDealColor(''); setDealEmoji(''); setDealLogo('');
    setTeaserFile(null); setCimFile(null); setNdaFile(null); setBuyers([]);
    setImportFile(null); setImportPreviewRows([]); setImportError(null);
    setDraftTemplates({});
    setModal({ type: 'deal_mode_select' });
  };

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
    await ensureSaved();
    setView('dashboard');
    await loadDeals();
  };

  const moveBuyer = async (buyerId: number, target: NdaBucket, pin = true) => {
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
    const body: Record<string, unknown> = { replyType, pinned: pin ? 1 : 0 };
    if (target === 'cimSent') body.cimStatus = 'sent';
    else if (target === 'signed') body.cimStatus = 'none';
    if (target === 'noReply') body.lastReplyAt = '';
    else if (target === 'safebox' && !buyer.lastReplyAt) body.lastReplyAt = now;
    await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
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
      };
    }));
    setMovingBuyer(null);
    setDraggingBuyerId(null);
  };

  const dismissNewReply = async (buyerId: number) => {
    await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hasNewReply: false }),
    });
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, hasNewReply: false } : b));
  };

  const unpinBuyer = async (buyerId: number) => {
    await fetch(`/api/buyers/${buyerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: 0 }),
    });
    if (activeDeal?.id) {
      postActivity(activeDeal.id, buyerId, 'buyer_unpinned', '');
    }
    setBuyers(prev => prev.map(b => b.id === buyerId ? { ...b, pinned: false } : b));
    setMovingBuyer(null);
  };

  const syncReplies = async () => {
    if (!activeDeal?.id) { showToast('Save the deal first before syncing replies', false); return; }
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

    sendResults = await Promise.all(targetBuyers.map(async (buyer) => {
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
    }));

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

  const openResend = (i: number) => {
    const buyer = buyers[i];
    if (!buyer) return;
    const { subject, body } = resolveTemplate('teaser', buyer.name);
    setComposeSubject(`Follow-Up: ${subject}`);
    setComposeBody(body);
    setComposeExtraFile(null);
    setComposeSending(false);
    setModal({ type: 'compose', emailType: 'teaser', buyerIndex: i, fresh: true });
  };

  const resendTeaserAll = async () => {
    if (!teaserFile) {
      showToast('Re-attach the Teaser CIM in Upload Docs before resending.', false);
      return;
    }
    if (!ndaFile) {
      showToast('Re-attach the NDA in Upload Docs before resending.', false);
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
        postActivity(dealId, buyer.id, 'teaser_resent', buyer.email);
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
        showToast(`Redlines ${decision === 'accept' ? 'accepted' : 'declined'} — reply sent to ${buyer.name}`, true);
        if (decision === 'accept' && buyer.id) moveBuyer(buyer.id, 'signed', false);
      } else {
        showToast(data.error || 'Failed to send reply', false);
      }
    } catch {
      showToast('Failed to send reply', false);
    }
  };

  const resolveTemplate = (type: keyof Templates, bName?: string) => {
    const t = templates[type];
    const replace = (s: string) => s
      .replaceAll('[Deal Name]', dealName || 'the deal')
      .replaceAll('[Buyer Name]', bName || '[Buyer Name]')
      .replaceAll('[Signature]', company.signature);
    return { subject: replace(t.subject), body: replace(t.body) };
  };

  const openEmailChain = (buyerIndex: number) => {
    setModal({ type: 'email_chain', buyerIndex });
  };

  const openRedlineModal = (buyerIndex: number, decision: 'accept' | 'decline') => {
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
  };

  const openCompose = (emailType: keyof Templates, buyerIndex: number, editOnly?: boolean) => {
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
  };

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
                      <div style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>{deal.createdAt} · {deal.buyers.length} buyers</div>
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
                        : <span className="deal-emoji" style={{ fontSize: 130, lineHeight: 1, userSelect: 'none', filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.15))' }}>{deal.emoji}</span>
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

        <Toast />
        <style>{`
          * { box-sizing: border-box; }
          body { margin: 0; }
          @keyframes spin { to { transform: rotate(360deg); } }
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
        <button
          onClick={() => { setView('dashboard'); loadDeals(); }}
          style={{ background: COLORS.white, border: `1px solid ${COLORS.border}`, borderRadius: 6, padding: '7px 14px', marginBottom: 16, fontSize: 13, color: '#6b7280', cursor: 'pointer', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}
        >
          ← Dashboard
        </button>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.25rem', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 30, fontWeight: 700, margin: '0 0 10px', color: '#0a1f3d' }}>{dealName || 'New Deal'}</h1>
            {buyers.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { label: 'Buyers',   value: buyers.length,                                                      color: COLORS.navy,  bg: '#e8eef7' },
                  { label: 'Signed',   value: buyers.filter(b => b.ndaStatus === 'signed').length,                color: '#065f46',     bg: '#d1fae5' },
                  { label: 'Declined', value: buyers.filter(b => b.ndaStatus === 'declined').length,              color: '#991b1b',     bg: '#fef2f2' },
                  { label: 'CIM',      value: buyers.filter(b => b.cimStatus === 'sent').length,                  color: '#5b21b6',     bg: '#ede9fe' },
                  { label: 'Pending',  value: buyers.filter(b => b.ndaStatus === 'none' && b.teaserStatus !== 'not_interested').length, color: '#92400e', bg: '#fef3c7' },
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
          {step === 0 && dealMode === 'automatic' && (
            <div>
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Upload Documents</div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>Upload your Teaser, NDA, and full CIM</div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: COLORS.red }}>*</span></label>
                <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
                  style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
              </div>

              <div style={{ display: 'flex', gap: 16, marginBottom: '1rem', flexWrap: 'wrap' }}>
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
                <div style={{ flex: 1, minWidth: 200 }}>
                  <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal icon</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {(dealEmoji || dealLogo) && (
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: dealLogo ? '#fff' : '#e2e8f0', border: `1px solid ${COLORS.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, overflow: 'hidden', flexShrink: 0 }}>
                        {dealLogo ? <img src={dealLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : dealEmoji}
                      </div>
                    )}
                    <input value={dealEmoji} onChange={e => { const val = e.target.value; if (!val) { setDealEmoji(''); setDealLogo(''); return; } const segs = [...segmenterRef.current.segment(val)]; setDealEmoji(segs[segs.length - 1]?.segment ?? ''); setDealLogo(''); }} placeholder="🏭 emoji"
                      style={{ width: 80, fontSize: 13, padding: '6px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text, textAlign: 'center' }} />
                    <span style={{ fontSize: 11, color: COLORS.muted }}>or</span>
                    <button onClick={() => document.getElementById('logo-input-auto')?.click()}
                      style={{ fontSize: 11, padding: '6px 10px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: '#fafafa', color: COLORS.text, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      {dealLogo ? 'Image set' : 'Upload image'}
                    </button>
                    <input id="logo-input-auto" type="file" accept="image/*" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; if (!f) return; const reader = new FileReader(); reader.onload = ev => { setDealLogo(ev.target?.result as string); setDealEmoji(''); }; reader.readAsDataURL(f); e.target.value = ''; }} />
                    {(dealEmoji || dealLogo) && <button onClick={() => { setDealEmoji(''); setDealLogo(''); }} style={{ fontSize: 11, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}>✕</button>}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Documents <span style={{ color: COLORS.red }}>*</span></label>
                {[
                  { label: 'Teaser CIM', sublabel: 'initial outreach', id: 'teaser-input', file: teaserFile, setter: setTeaserFile, existing: activeDeal?.teaserFile },
                  { label: 'NDA Template', sublabel: 'interested buyers', id: 'nda-input', file: ndaFile, setter: setNdaFile, existing: activeDeal?.ndaFile },
                  { label: 'Full CIM', sublabel: 'post-NDA', id: 'cim-input', file: cimFile, setter: setCimFile, existing: activeDeal?.cimFile },
                ].map(doc => (
                  <div key={doc.id} onClick={() => document.getElementById(doc.id)?.click()}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', marginBottom: 6, borderRadius: 8,
                      border: `1px dashed ${doc.file ? COLORS.green : doc.existing ? '#f59e0b' : '#cbd5e1'}`,
                      background: doc.file ? '#f0fdf4' : doc.existing ? '#fffbeb' : '#fafafa', cursor: 'pointer' }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.navy, flexShrink: 0 }}>{doc.label}</span>
                    <span style={{ fontSize: 11, color: COLORS.muted, flexShrink: 0 }}>· {doc.sublabel}</span>
                    <span style={{ fontSize: 11, flex: 1, textAlign: 'right', color: doc.file ? '#166534' : doc.existing ? '#92400e' : '#94a3b8', fontWeight: doc.file || doc.existing ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>
                      {doc.file ? doc.file.name : doc.existing ? doc.existing : 'click to attach'}
                    </span>
                    <input id={doc.id} type="file" accept=".pdf,.doc,.docx" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; if (f) doc.setter(f); e.target.value = ''; }} />
                  </div>
                ))}
              </div>

              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 12px', marginBottom: '1.25rem', fontSize: 11, color: '#92400e' }}>
                Documents are only sent when you explicitly trigger it
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                {(() => {
                  const canProceed = !!dealName && !!(teaserFile || activeDeal?.teaserFile) && !!(cimFile || activeDeal?.cimFile) && !!(ndaFile || activeDeal?.ndaFile);
                  return (
                    <button onClick={() => setStep(1)} disabled={!canProceed}
                      style={{ background: canProceed ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, fontWeight: 600, cursor: canProceed ? 'pointer' : 'not-allowed' }}>
                      Add Buyers →
                    </button>
                  );
                })()}
              </div>
            </div>
          )}

          {step === 0 && (dealMode === 'manual' || dealMode === 'hybrid') && (
            <div>
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Deal Setup</div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>{dealMode === 'hybrid' ? 'Name your deal — you\'ll send via Zoho and sync replies here' : 'Name your deal and set a color or icon'}</div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: COLORS.red }}>*</span></label>
                <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
                  style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
              </div>

              <div style={{ display: 'flex', gap: 16, marginBottom: '1.5rem', flexWrap: 'wrap' }}>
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
                <div style={{ flex: 1, minWidth: 200 }}>
                  <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal icon</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {(dealEmoji || dealLogo) && (
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: dealLogo ? '#fff' : '#e2e8f0', border: `1px solid ${COLORS.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, overflow: 'hidden', flexShrink: 0 }}>
                        {dealLogo ? <img src={dealLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : dealEmoji}
                      </div>
                    )}
                    <input value={dealEmoji} onChange={e => { const val = e.target.value; if (!val) { setDealEmoji(''); setDealLogo(''); return; } const segs = [...segmenterRef.current.segment(val)]; setDealEmoji(segs[segs.length - 1]?.segment ?? ''); setDealLogo(''); }} placeholder="🏭 emoji"
                      style={{ width: 80, fontSize: 13, padding: '6px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text, textAlign: 'center' }} />
                    <span style={{ fontSize: 11, color: COLORS.muted }}>or</span>
                    <button onClick={() => document.getElementById('logo-input-manual')?.click()}
                      style={{ fontSize: 11, padding: '6px 10px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: '#fafafa', color: COLORS.text, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      {dealLogo ? 'Image set' : 'Upload image'}
                    </button>
                    <input id="logo-input-manual" type="file" accept="image/*" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; if (!f) return; const reader = new FileReader(); reader.onload = ev => { setDealLogo(ev.target?.result as string); setDealEmoji(''); }; reader.readAsDataURL(f); e.target.value = ''; }} />
                    {(dealEmoji || dealLogo) && <button onClick={() => { setDealEmoji(''); setDealLogo(''); }} style={{ fontSize: 11, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}>✕</button>}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={() => setStep(1)} disabled={!dealName}
                  style={{ background: dealName ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, fontWeight: 600, cursor: dealName ? 'pointer' : 'not-allowed' }}>
                  Add Buyers →
                </button>
              </div>
            </div>
          )}

          {/* Step 1 — Add Buyers */}
          {step === 1 && (() => {
            const addSelected = () => {
              const toAdd = Array.from(crmSelected.values())
                .filter(c => c.email && !buyers.some(b => b.email === c.email))
                .map(c => ({ name: c.name, email: c.email, company: c.company, teaserStatus: 'pending' as const, ndaStatus: 'none' as const, cimStatus: 'none' as const, zohoRecordId: c.id, zohoModule: c.module }));
              setBuyers(prev => [...prev, ...toAdd]);
              setCrmSelected(new Map());
            };
            const handleCrmSearch = (val: string) => {
              setCrmSearch(val);
              if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current);
              crmDebounceRef.current = setTimeout(() => loadCrmContacts(1, val, false), 400);
            };
            const toggleSelect = (contact: CrmContact) => {
              setCrmSelected(prev => { const next = new Map(prev); next.has(contact.email) ? next.delete(contact.email) : next.set(contact.email, contact); return next; });
            };
            const switchSource = (src: 'crm' | 'campaign' | 'import') => {
              setBuyerSource(src);
              setCrmContacts([]);
              setCrmSelected(new Map());
              setCrmHasMore(false);
              setSelectedCampaignKey('');
              if (src === 'crm') {
                setCrmSearch('');
                loadCrmContacts(1, '', false);
              } else if (src === 'campaign') {
                if (campaignLists.length === 0) loadCampaignLists();
              }
            };
            return (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Add Buyers</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>{dealMode === 'manual' ? 'Import from Zoho CRM, a Campaigns list, or upload a file' : 'Import from Zoho CRM or a Campaigns list'}</div>
                  </div>
                </div>

                {/* Source toggle */}
                <div style={{ display: 'flex', gap: 6, marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                  {(['crm', 'campaign', ...(dealMode === 'manual' ? ['import'] : [])] as ('crm' | 'campaign' | 'import')[]).map(src => (
                    <button key={src} onClick={() => switchSource(src)}
                      style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, border: `1px solid ${buyerSource === src ? COLORS.navy : COLORS.border}`, background: buyerSource === src ? COLORS.navy : COLORS.white, color: buyerSource === src ? '#fff' : COLORS.text, cursor: 'pointer', fontWeight: buyerSource === src ? 600 : 400 }}>
                      {src === 'crm' ? 'From CRM' : src === 'campaign' ? 'From Campaign List' : 'Import File'}
                    </button>
                  ))}
                </div>

                {buyerSource === 'campaign' && (
                  <div style={{ marginBottom: '0.75rem' }}>
                    {campaignListsLoading && <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 0' }}>Loading campaign lists…</div>}
                    {!campaignListsLoading && campaignLists.length === 0 && (
                      <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 12px', background: '#fef3c7', borderRadius: 8, border: '1px solid #fcd34d' }}>
                        No campaign lists found. Ensure <code>ZohoCampaigns.mailinglists.READ</code> scope is granted and reload.
                        <button onClick={loadCampaignLists} style={{ marginLeft: 8, fontSize: 11, padding: '3px 8px', borderRadius: 6, border: `1px solid ${COLORS.border}`, background: '#fff', cursor: 'pointer' }}>Retry</button>
                      </div>
                    )}
                    {!campaignListsLoading && campaignLists.length > 0 && (
                      <select value={selectedCampaignKey} onChange={e => e.target.value && loadCampaignContacts(e.target.value)}
                        style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' as const }}>
                        <option value="">— Select a mailing list —</option>
                        {campaignLists.map(l => (
                          <option key={l.listKey} value={l.listKey}>{l.name} ({l.subscriberCount} subscribers)</option>
                        ))}
                      </select>
                    )}
                    {campaignContactsLoading && <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 0' }}>Loading subscribers…</div>}
                  </div>
                )}

                {buyerSource === 'crm' && (
                  <input
                    value={crmSearch}
                    onChange={e => handleCrmSearch(e.target.value)}
                    placeholder="Search by name, email, or company…"
                    style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', marginBottom: '0.75rem', boxSizing: 'border-box' as const, color: COLORS.text }}
                  />
                )}

                {buyerSource === 'import' ? (
                  <div style={{ marginBottom: '1.25rem' }}>
                    <div
                      onClick={() => document.getElementById('import-file-input')?.click()}
                      style={{ border: `2px dashed ${importFile ? COLORS.green : '#cbd5e1'}`, borderRadius: 10, padding: '20px', cursor: 'pointer', background: importFile ? '#f0fdf4' : '#fafafa', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: '0.75rem', textAlign: 'center' }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: importFile ? '#166534' : COLORS.muted }}>
                        {importFile ? importFile.name : 'Click to upload a file'}
                      </div>
                      <div style={{ fontSize: 11, color: COLORS.muted }}>Accepts .csv, .xlsx, or .xls — must have an email column</div>
                      {importFile && <button onClick={e => { e.stopPropagation(); setImportFile(null); setImportPreviewRows([]); setImportError(null); }} style={{ fontSize: 11, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer' }}>✕ Remove</button>}
                      <input id="import-file-input" type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }}
                        onChange={e => { const f = e.target.files?.[0]; if (f) { setImportFile(f); parseImportFile(f); } e.target.value = ''; }} />
                    </div>
                    {importError && (
                      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#991b1b', marginBottom: '0.75rem' }}>{importError}</div>
                    )}
                    {importPreviewRows.length > 0 && (
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.muted, marginBottom: 6 }}>{importPreviewRows.length} buyers detected — preview (first 5):</div>
                        <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 10, overflow: 'hidden', marginBottom: '0.75rem' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                              <tr style={{ background: '#f8fafc' }}>
                                {['Name', 'Email', 'Company'].map(h => (
                                  <th key={h} style={{ textAlign: 'left', padding: '8px 12px', fontWeight: 600, color: COLORS.muted, borderBottom: `1px solid ${COLORS.border}` }}>{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {importPreviewRows.slice(0, 5).map((r, i) => (
                                <tr key={i} style={{ borderBottom: i < Math.min(importPreviewRows.length, 5) - 1 ? `1px solid ${COLORS.border}` : 'none' }}>
                                  <td style={{ padding: '8px 12px', color: COLORS.navy, fontWeight: 500 }}>{r.name || '—'}</td>
                                  <td style={{ padding: '8px 12px', color: COLORS.text }}>{r.email}</td>
                                  <td style={{ padding: '8px 12px', color: COLORS.muted }}>{r.company || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button onClick={confirmImport}
                            style={{ background: COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                            Add {importPreviewRows.length} Buyer{importPreviewRows.length !== 1 ? 's' : ''}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div ref={crmListRef} style={{ maxHeight: 280, overflowY: 'auto', border: `1px solid ${COLORS.border}`, borderRadius: 10, marginBottom: '0.75rem' }}>
                      {crmLoading && <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: COLORS.muted }}>Loading…</div>}
                      {!crmLoading && crmContacts.length === 0 && <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: COLORS.muted }}>No contacts found</div>}
                      {!crmLoading && crmContacts.map(c => {
                        const selected = crmSelected.has(c.email ?? '');
                        const already = buyers.some(b => b.email === c.email);
                        return (
                          <div key={c.id}
                            onClick={() => !already && toggleSelect(c)}
                            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderBottom: '1px solid #f8fafc', background: selected ? '#eff6ff' : '#fff', cursor: already ? 'not-allowed' : 'pointer', opacity: already ? 0.5 : 1 }}>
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
                      {crmAppending && <div style={{ padding: '10px', textAlign: 'center', fontSize: 12, color: COLORS.muted }}>Loading more…</div>}
                      {!crmLoading && !crmAppending && crmHasMore && (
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
                  </>
                )}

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
                  {dealMode === 'automatic' ? (
                    <button onClick={() => setStep(2)} disabled={buyers.length === 0}
                      style={{ background: buyers.length > 0 ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                      Review &amp; Send →
                    </button>
                  ) : (
                    <button onClick={async () => { await ensureSaved(); setStep(2); }} disabled={buyers.length === 0}
                      style={{ background: buyers.length > 0 ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                      Track Status →
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Step 2 — Send Teaser (automatic only) */}
          {step === 2 && dealMode === 'automatic' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Send Teaser</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>Select buyers and send via Zoho ({buyers.length} total)</div>
                  </div>
                </div>
                <button onClick={() => setModal({ type: 'email_preview', emailType: 'teaser' })}
                  style={{ fontSize: 12, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.navy, fontWeight: 500 }}>
                  Preview Email
                </button>
              </div>
              {!zohoConnected && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>Zoho not connected — emails won&apos;t send until credentials are configured in Settings.</span>
                </div>
              )}
              <div style={{ background: quotaToday >= 90 ? '#fef3c7' : '#f0fdf4', border: `1px solid ${quotaToday >= 90 ? '#fcd34d' : '#bbf7d0'}`, borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: quotaToday >= 90 ? '#92400e' : '#166534', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span><strong>{quotaToday} / 100</strong> emails sent today via Zoho</span>
                {teaserSelected.size + quotaToday > 100 && <span style={{ fontWeight: 600 }}>Sending {teaserSelected.size} would exceed the daily limit</span>}
              </div>
              <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, marginBottom: '1rem' }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 6, textTransform: 'uppercase' as const, letterSpacing: 0.5, fontWeight: 600 }}>Email summary</div>
                <div style={{ fontSize: 12, color: COLORS.text, lineHeight: 1.8 }}>
                  <div><strong>Subject:</strong> {resolveTemplate('teaser').subject}</div>
                  <div><strong>Attachments:</strong> {teaserFile?.name || activeDeal?.teaserFile}{(ndaFile?.name || activeDeal?.ndaFile) ? `, ${ndaFile?.name || activeDeal?.ndaFile}` : ''}</div>
                  <div><strong>Recipients:</strong> {teaserSelected.size} of {buyers.filter(b => b.teaserStatus === 'pending').length} pending buyers selected</div>
                </div>
              </div>
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.text }}>Select recipients:</div>
                  {(() => { const pending = buyers.filter(b => b.teaserStatus === 'pending'); return (
                    <button onClick={() => teaserSelected.size === pending.length && pending.length > 0 ? setTeaserSelected(new Set()) : setTeaserSelected(new Set(pending.map(b => b.email)))}
                      style={{ fontSize: 11, padding: '3px 10px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.navy, fontWeight: 600 }}>
                      {teaserSelected.size === pending.length && pending.length > 0 ? 'Deselect All' : 'Select All'}
                    </button>
                  ); })()}
                </div>
                {buyers.map((b, i) => {
                  const alreadySent = b.teaserStatus !== 'pending';
                  const checked = teaserSelected.has(b.email);
                  return (
                    <div key={i} onClick={() => { if (alreadySent) return; setTeaserSelected(prev => { const next = new Set(prev); if (next.has(b.email)) next.delete(b.email); else next.add(b.email); return next; }); }}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: COLORS.text, padding: '7px 10px', borderRadius: 8, marginBottom: 2, cursor: alreadySent ? 'default' : 'pointer', opacity: alreadySent ? 0.55 : 1, background: checked ? '#eff6ff' : '#f8fafc', border: `1px solid ${checked ? '#bfdbfe' : COLORS.border}` }}>
                      <input type="checkbox" checked={checked} readOnly disabled={alreadySent} style={{ width: 14, height: 14, accentColor: COLORS.accent, flexShrink: 0, cursor: alreadySent ? 'default' : 'pointer', pointerEvents: 'none' }} />
                      <div style={{ width: 26, height: 26, borderRadius: 6, background: alreadySent ? '#cbd5e1' : checked ? COLORS.accent : '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontWeight: alreadySent ? 500 : 600, color: alreadySent ? COLORS.muted : COLORS.text }}>{b.name}</span>
                        {b.company && <span style={{ color: COLORS.muted, marginLeft: 6 }}>{b.company}</span>}
                        <div style={{ fontSize: 11, color: COLORS.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{b.email}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                        {alreadySent && <span style={{ fontSize: 9, fontWeight: 700, color: '#16a34a', background: '#dcfce7', border: '1px solid #86efac', borderRadius: 4, padding: '1px 4px', letterSpacing: 0.3 }}>SENT</span>}
                        {draftTemplates[b.email] && <span style={{ fontSize: 9, fontWeight: 700, color: '#7c3aed', background: '#ede9fe', border: '1px solid #c4b5fd', borderRadius: 4, padding: '1px 4px', letterSpacing: 0.3 }}>EDITED</span>}
                        <button onClick={e => { e.stopPropagation(); openCompose('teaser', i, true); }}
                          style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.muted }}>Edit</button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button onClick={() => setStep(1)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => teaserSelected.size > 0 && setModal({ type: 'send_confirm', count: teaserSelected.size })} disabled={teaserSelected.size === 0}
                  style={{ background: teaserSelected.size === 0 ? '#94a3b8' : COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: teaserSelected.size === 0 ? 'not-allowed' : 'pointer', fontWeight: 600 }}>
                  Send Teaser to {teaserSelected.size} Buyer{teaserSelected.size !== 1 ? 's' : ''} →
                </button>
              </div>
            </div>
          )}

          {/* Step 3 — Tracking kanban (automatic) */}
          {step === 3 && dealMode === 'automatic' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Tracking</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>Track buyer responses — emails trigger via Zoho</div>
                </div>
                <button onClick={syncReplies} disabled={isSyncing}
                  style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '7px 14px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text, cursor: isSyncing ? 'not-allowed' : 'pointer', opacity: isSyncing ? 0.6 : 1, fontWeight: 600 }}>
                  {isSyncing ? <><Spinner />Syncing…</> : '↩ Sync Replies'}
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
                        action={col.bucket === 'noReply' && colBuyers.length > 0 ? (
                          <button onClick={() => { if (!teaserFile) { showToast('Re-attach the teaser file first — go back to Upload Docs.', false); return; } setModal({ type: 'resend_all_confirm' }); }}
                            disabled={resendingAll}
                            style={{ width: '100%', fontSize: 11, padding: '6px 0', borderRadius: 8, cursor: resendingAll ? 'not-allowed' : 'pointer', border: 'none', background: COLORS.navy, color: '#fff', fontWeight: 600, opacity: resendingAll ? 0.6 : 1 }}>
                            {resendingAll ? 'Sending…' : `↩ Resend All (${colBuyers.length})`}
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
                                  onDismissNewReply={b.id ? () => dismissNewReply(b.id!) : undefined}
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
                <button onClick={() => setStep(2)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => setStep(4)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
              </div>
            </div>
          )}

          {/* Step 2 — Tracking kanban (hybrid) */}
          {step === 2 && dealMode === 'hybrid' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Tracking</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>Sync replies from Zoho — send emails directly in Zoho with the deal name in the subject</div>
                </div>
                <button onClick={syncReplies} disabled={isSyncing}
                  style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '7px 14px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text, cursor: isSyncing ? 'not-allowed' : 'pointer', opacity: isSyncing ? 0.6 : 1, fontWeight: 600 }}>
                  {isSyncing ? <><Spinner />Syncing…</> : '↩ Sync Replies'}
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
                      <ColHeader text={col.label} count={colBuyers.length} color={col.color} bg={col.bg} />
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
                                  onDismissNewReply={b.id ? () => dismissNewReply(b.id!) : undefined}
                                  hideEmailActions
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
                <button onClick={() => setStep(1)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => setStep(3)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
              </div>
            </div>
          )}

          {step === 2 && dealMode === 'manual' && (() => {
            const Chk = ({ active, color, onClick, disabled }: { active: boolean; color: string; onClick: () => void; disabled?: boolean }) => (
              <button onClick={onClick} disabled={disabled} style={{
                width: 22, height: 22, borderRadius: 5, border: `1.5px solid ${active ? color : '#cbd5e1'}`,
                background: active ? color : '#fff', cursor: disabled ? 'not-allowed' : 'pointer',
                fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                color: active ? '#fff' : 'transparent', padding: 0, transition: 'all 0.1s', flexShrink: 0,
              }}>✓</button>
            );
            const q = trackingSearch.toLowerCase();
            const filteredBuyers = trackingSearch
              ? buyers.filter(b => b.name.toLowerCase().includes(q) || b.email.toLowerCase().includes(q) || (b.company || '').toLowerCase().includes(q))
              : buyers;
            return (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Tracking</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>Update buyer statuses</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      onClick={async () => {
                        const toMark = filteredBuyers.filter(b => b.id && b.teaserStatus !== 'sent');
                        await Promise.all(toMark.map(b => updateBuyerFields(b.id!, {
                          teaserStatus: 'sent',
                          ndaStatus: b.ndaStatus === 'none' ? 'sent' : b.ndaStatus,
                        })));
                      }}
                      style={{ fontSize: 12, padding: '6px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: '#fff', color: COLORS.navy, cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap' as const }}
                    >
                      Check All Sent
                    </button>
                    <div style={{ position: 'relative' }}>
                      <input
                        value={trackingSearch}
                        onChange={e => setTrackingSearch(e.target.value)}
                        placeholder="Search buyers…"
                        style={{ fontSize: 13, padding: '7px 12px', paddingRight: trackingSearch ? 30 : 12, borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, width: 220 }}
                      />
                      {trackingSearch && (
                        <button onClick={() => setTrackingSearch('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 14, padding: 0, lineHeight: 1 }}>✕</button>
                      )}
                    </div>
                    <span style={{ fontSize: 12, color: COLORS.muted, whiteSpace: 'nowrap' as const }}>
                      {trackingSearch ? `${filteredBuyers.length} of ${buyers.length}` : `${buyers.length} buyer${buyers.length !== 1 ? 's' : ''}`}
                    </span>
                  </div>
                </div>

                <div style={{ marginBottom: '1.25rem' }}>
                  <div style={{ overflowX: 'auto', border: `1px solid ${COLORS.border}`, borderRadius: 10, overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ background: '#f8fafc' }}>
                          {['Name', 'Company', 'Email', 'Sent', 'Signed', 'Declined', 'CIM', ''].map(h => (
                            <th key={h} style={{ textAlign: h === 'Sent' || h === 'Signed' || h === 'Declined' || h === 'CIM' ? 'center' : 'left', padding: '10px 12px', fontWeight: 600, color: COLORS.muted, fontSize: 11, textTransform: 'uppercase' as const, letterSpacing: 0.5, borderBottom: `1px solid ${COLORS.border}`, whiteSpace: 'nowrap' as const }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {buyers.length === 0 && (
                          <tr>
                            <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: COLORS.muted, fontSize: 13 }}>No buyers added yet. Go back to add buyers.</td>
                          </tr>
                        )}
                        {filteredBuyers.length === 0 && buyers.length > 0 && (
                          <tr>
                            <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: COLORS.muted, fontSize: 13 }}>No buyers match "{trackingSearch}"</td>
                          </tr>
                        )}
                        {filteredBuyers.map((b, i) => {
                          const outreachSent = b.teaserStatus === 'sent';
                          const ndaSigned = b.ndaStatus === 'signed';
                          const ndaDeclined = b.ndaStatus === 'declined';
                          return (
                            <tr key={b.id ?? i} style={{ borderBottom: i < filteredBuyers.length - 1 ? `1px solid ${COLORS.border}` : 'none', background: COLORS.white }}>
                              <td style={{ padding: '10px 12px', fontWeight: 600, color: COLORS.navy, whiteSpace: 'nowrap' as const }}>{b.name}</td>
                              <td style={{ padding: '10px 12px', color: COLORS.muted, fontSize: 12 }}>{b.company || '—'}</td>
                              <td style={{ padding: '10px 12px', color: COLORS.muted, fontSize: 12 }}>{b.email}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                <Chk active={outreachSent} color="#0891b2" disabled={!b.id}
                                  onClick={() => b.id && updateBuyerFields(b.id, outreachSent
                                    ? { teaserStatus: 'pending', ndaStatus: b.ndaStatus === 'sent' ? 'none' : b.ndaStatus }
                                    : { teaserStatus: 'sent', ndaStatus: b.ndaStatus === 'none' ? 'sent' : b.ndaStatus }
                                  )} />
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                <Chk active={ndaSigned} color="#059669" disabled={!b.id}
                                  onClick={() => b.id && updateBuyerField(b.id, 'ndaStatus', ndaSigned ? 'sent' : 'signed')} />
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                <Chk active={ndaDeclined} color="#dc2626" disabled={!b.id}
                                  onClick={() => b.id && updateBuyerField(b.id, 'ndaStatus', ndaDeclined ? 'sent' : 'declined')} />
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                <Chk active={b.cimStatus === 'sent'} color="#7c3aed" disabled={!b.id}
                                  onClick={() => b.id && updateBuyerField(b.id, 'cimStatus', b.cimStatus === 'sent' ? 'none' : 'sent')} />
                              </td>
                              <td style={{ padding: '8px 12px' }}>
                                <button onClick={async () => {
                                  if (b.id) await fetch(`/api/buyers/${b.id}`, { method: 'DELETE' });
                                  setBuyers(prev => b.id ? prev.filter(x => x.id !== b.id) : prev.filter((_, j) => j !== buyers.indexOf(b)));
                                }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 14, padding: '2px 6px' }}>✕</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {buyers.some(b => !b.id) && (
                    <div style={{ fontSize: 11, color: '#92400e', marginTop: 6 }}>Some buyers are unsaved — go back and re-enter the step to save them first.</div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button onClick={() => setStep(1)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                  <button onClick={() => setStep(3)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
                </div>
              </div>
            );
          })()}

          {/* Step 3/4 — Summary */}
          {((step === 3 && (dealMode === 'manual' || dealMode === 'hybrid')) || (step === 4 && dealMode === 'automatic')) && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Deal Summary</div>
                  <div style={{ fontSize: 12, color: COLORS.muted }}>{dealName} — full pipeline overview</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 10, marginBottom: '1.25rem' }}>
                {[
                  { label: 'Total Buyers',   value: buyers.length,                                       bg: '#f8fafc', color: COLORS.navy },
                  { label: 'CIM Delivered',  value: buyers.filter(b => b.cimStatus === 'sent').length,   bg: '#ede9fe', color: '#5b21b6' },
                  { label: 'NDA Signed',     value: signedBuyers.length,                                 bg: '#d1fae5', color: '#065f46' },
                  { label: 'Redlined',       value: redlinedBuyers.length,                               bg: '#dbeafe', color: '#1e40af' },
                  { label: 'Declined',       value: declinedBuyers.length,                               bg: '#fef2f2', color: '#991b1b' },
                  { label: 'Awaiting Reply', value: noReplyBuyers.length,                                bg: '#fef3c7', color: '#92400e' },
                  { label: 'Safebox',      value: safeboxBuyers.length,                                bg: '#fff7ed', color: '#c2410c' },
                ].map(s => (
                  <div key={s.label} style={{ background: s.bg, borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: s.color, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>

              <div style={{ background: '#f8fafc', borderRadius: 10, border: `1px solid ${COLORS.border}`, marginBottom: '1.25rem', overflow: 'hidden' }}>
                <div style={{ fontSize: 11, color: COLORS.muted, padding: '10px 14px 6px', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600, borderBottom: `1px solid ${COLORS.border}` }}>Buyer status</div>
                {buyers.length === 0 && <div style={{ fontSize: 12, color: COLORS.muted, padding: '12px 14px' }}>No buyers added yet.</div>}
                {buyers.map((b, i) => {
                  const { dotColor, label, labelColor, labelBg } =
                    b.cimStatus === 'sent'                ? { dotColor: '#7c3aed', label: 'CIM Delivered',   labelColor: '#5b21b6', labelBg: '#ede9fe' } :
                    b.replyType === 'signed'              ? { dotColor: '#16a34a', label: 'NDA Signed',       labelColor: '#065f46', labelBg: '#d1fae5' } :
                    b.replyType === 'redlined'            ? { dotColor: '#2563eb', label: 'Redlined',          labelColor: '#1e40af', labelBg: '#dbeafe' } :
                    b.replyType === 'declined'            ? { dotColor: '#dc2626', label: 'Declined',           labelColor: '#991b1b', labelBg: '#fef2f2' } :
                    (b.lastReplyAt && !b.replyType)       ? { dotColor: '#ea580c', label: 'Safebox',            labelColor: '#c2410c', labelBg: '#fff7ed' } :
                    b.teaserStatus === 'sent'             ? { dotColor: '#d97706', label: 'Awaiting Reply',    labelColor: '#92400e', labelBg: '#fef3c7' } :
                                                            { dotColor: COLORS.muted, label: 'Pending',            labelColor: COLORS.muted, labelBg: '#e2e8f0' };
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: i < buyers.length - 1 ? `1px solid ${COLORS.border}` : 'none', background: COLORS.white }}>
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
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
                <button onClick={() => setStep(dealMode === 'automatic' ? 3 : 2)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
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
