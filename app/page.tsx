'use client';
import React, { useState, useEffect, useRef } from 'react';
import { useTemplates } from './context/TemplatesContext';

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
};

type CrmContact = { id: string; name: string; email: string; company: string; title: string; module: string };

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
  dealName: string;
  subject: string;
  body: string;
  file: File | null;
}): Promise<{ success: boolean; error?: string }> {
  const { emailType, buyer, dealName, subject, body, file } = params;
  let fileBase64: string | undefined;
  if (file) fileBase64 = await fileToBase64(file);
  const res = await fetch('/zoho', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emailType, buyer, dealName, subject, emailBody: body,
      fileBase64, fileName: file?.name,
      zohoRecordId: buyer.zohoRecordId,
      zohoModule: buyer.zohoModule,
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
};

type Modal =
  | { type: 'email_preview'; emailType: 'teaser' | 'nda' | 'cim' | 'thankyou'; buyerIndex?: number }
  | { type: 'send_confirm'; count: number }
  | { type: 'send_success'; count: number }
  | { type: 'send_error' }
  | { type: 'email_templates' }
  | { type: 'crm_picker' }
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
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [hoveredDeal, setHoveredDeal] = useState<number | null>(null);
  const [zohoConnected, setZohoConnected] = useState(false);
  const [quotaToday, setQuotaToday] = useState(0);
  const [sendingTeaser, setSendingTeaser] = useState(false);
  const [buyerLoading, setBuyerLoading] = useState<Record<number, boolean>>({});
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [deals, setDeals] = useState<Deal[]>([]);

  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);
  const [step, setStep] = useState(0);
  const [dealName, setDealName] = useState('');
  const [teaserFile, setTeaserFile] = useState<File | null>(null);
  const [cimFile, setCimFile] = useState<File | null>(null);
  const [ndaFile, setNdaFile] = useState<File | null>(null);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [company] = useState({ signature: 'Best regards,\nArdent Advisory Group' });
  const { templates } = useTemplates();

  // CRM picker state
  const [crmContacts, setCrmContacts] = useState<CrmContact[]>([]);
  const [crmSearch, setCrmSearch] = useState('');
  const [crmPage, setCrmPage] = useState(1);
  const [crmHasMore, setCrmHasMore] = useState(false);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmSelected, setCrmSelected] = useState<Set<string>>(new Set());
  const crmDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        buyers: ((d.buyers as Record<string, unknown>[]) || []).map((b) => ({
          id: b.id as number,
          name: b.name as string,
          email: b.email as string,
          company: b.company as string,
          teaserStatus: b.teaser_status as Buyer['teaserStatus'],
          ndaStatus: b.nda_status as Buyer['ndaStatus'],
          cimStatus: b.cim_status as Buyer['cimStatus'],
          zohoRecordId: b.zoho_record_id as string,
          zohoModule: b.zoho_module as string,
        })),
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

  const loadCrmContacts = async (pageNum: number, searchStr: string, append: boolean) => {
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
        }),
      });
      // Save any buyers added since last save (those without an id)
      const updatedBuyers: Buyer[] = [];
      for (const buyer of buyers) {
        if (!buyer.id) {
          const br = await fetch('/api/buyers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dealId: activeDeal.id, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
          });
          const bd = await br.json();
          updatedBuyers.push({ ...buyer, id: bd.buyer.id });
        } else {
          updatedBuyers.push(buyer);
        }
      }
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
        }),
      });
      const data = await res.json();
      const newId: number = data.deal.id;
      const savedBuyers: Buyer[] = [];
      for (const buyer of buyers) {
        const br = await fetch('/api/buyers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dealId: newId, name: buyer.name, email: buyer.email, company: buyer.company, zohoRecordId: buyer.zohoRecordId, zohoModule: buyer.zohoModule }),
        });
        const bd = await br.json();
        savedBuyers.push({ ...buyer, id: bd.buyer.id });
      }
      const newDeal: Deal = {
        id: newId, name: dealName || 'Untitled Deal',
        teaserFile: teaserFile?.name || '', cimFile: cimFile?.name || '', ndaFile: ndaFile?.name || '',
        stage: currentStage,
        createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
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
  const stageConfig: Record<string, { label: string; color: string; bg: string; icon: string; pct: number }> = {
    upload:   { label: 'Upload',      color: '#92400e', bg: '#fef3c7', icon: '📁', pct: 10 },
    outreach: { label: 'Outreach',    color: '#1e40af', bg: '#dbeafe', icon: '📤', pct: 40 },
    nda:      { label: 'NDA',         color: '#5b21b6', bg: '#ede9fe', icon: '🤝', pct: 70 },
    complete: { label: 'Complete',    color: '#065f46', bg: '#d1fae5', icon: '✅', pct: 100 },
  };

  const teaserSentCount = buyers.filter(b => b.teaserStatus !== 'pending').length;
  const interestedCount = buyers.filter(b => b.teaserStatus === 'interested').length;
  const ndaSignedCount = buyers.filter(b => b.ndaStatus === 'signed').length;
  const cimSentCount = buyers.filter(b => b.cimStatus === 'sent').length;

  const openNewDeal = () => {
    setActiveDeal(null); setStep(0); setDealName('');
    setTeaserFile(null); setCimFile(null); setNdaFile(null); setBuyers([]);
    setView('deal');
  };

  const openExistingDeal = (deal: Deal) => {
    setActiveDeal(deal); setDealName(deal.name); setBuyers(deal.buyers);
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

  const deleteDeal = async (id: number) => {
    if (!confirm('Delete this deal?')) return;
    if (id > 0) await fetch(`/api/deals/${id}`, { method: 'DELETE' });
    await loadDeals();
  };

  const addBuyer = () => {
    if (!buyerName || !buyerEmail) return;
    setBuyers(prev => [...prev, { name: buyerName, email: buyerEmail, company: buyerCompany, teaserStatus: 'pending', ndaStatus: 'none', cimStatus: 'none' }]);
    setBuyerName(''); setBuyerEmail(''); setBuyerCompany('');
  };

  const sendTeaser = async () => {
    setSendingTeaser(true);
    let successCount = 0;
    let failCount = 0;

    const { dealId, currentBuyers } = await ensureSaved();

    for (const buyer of currentBuyers) {
      const { subject, body } = resolveTemplate('teaser', buyer.name);
      const result = await sendViaZoho({ emailType: 'teaser', buyer, dealName, subject, body, file: teaserFile });
      if (result.success) {
        if (buyer.id) {
          await fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teaserStatus: 'sent' }) });
          await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'teaser_sent', details: buyer.email }) });
        }
        successCount++;
      } else {
        failCount++;
      }
    }

    setSendingTeaser(false);
    if (failCount === 0) {
      setBuyers(prev => prev.map(b => ({ ...b, teaserStatus: 'sent' as const })));
      setModal({ type: 'send_success', count: successCount });
    } else {
      if (successCount > 0) setBuyers(prev => prev.map(b => ({ ...b, teaserStatus: 'sent' as const })));
      setModal({ type: 'send_error' });
    }
  };

  const setTeaserResponse = async (i: number, response: 'interested' | 'not_interested') => {
    const buyer = buyers[i];
    const dealId = activeDeal?.id ?? 0;
    setBuyerLoading(prev => ({ ...prev, [i]: true }));

    if (response === 'interested') {
      const { subject, body } = resolveTemplate('nda', buyer.name);
      const result = await sendViaZoho({ emailType: 'nda', buyer, dealName, subject, body, file: ndaFile });
      if (result.success) {
        if (buyer.id) {
          await fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teaserStatus: 'interested', ndaStatus: 'sent' }) });
          await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'nda_sent', details: buyer.email }) });
        }
        setBuyers(prev => prev.map((b, idx) => idx === i ? { ...b, teaserStatus: 'interested', ndaStatus: 'sent' } : b));
        showToast(`NDA sent to ${buyer.name}`, true);
      } else {
        showToast(`Failed to send NDA to ${buyer.name}: ${result.error}`, false);
      }
    } else {
      const { subject, body } = resolveTemplate('thankyou', buyer.name);
      const result = await sendViaZoho({ emailType: 'thankyou', buyer, dealName, subject, body, file: null });
      if (result.success) {
        if (buyer.id) {
          await fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teaserStatus: 'not_interested' }) });
          await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'not_interested', details: buyer.email }) });
        }
        showToast(`Thank-you email sent to ${buyer.name}`, true);
      } else {
        showToast(`Failed to send thank-you to ${buyer.name}: ${result.error}`, false);
      }
      setBuyers(prev => prev.map((b, idx) => idx === i ? { ...b, teaserStatus: 'not_interested' } : b));
    }

    setBuyerLoading(prev => ({ ...prev, [i]: false }));
  };

  const setNdaResponse = async (i: number, response: 'signed' | 'declined') => {
    const buyer = buyers[i];
    const dealId = activeDeal?.id ?? 0;
    setBuyerLoading(prev => ({ ...prev, [i]: true }));

    if (response === 'signed') {
      const { subject, body } = resolveTemplate('cim', buyer.name);
      const result = await sendViaZoho({ emailType: 'cim', buyer, dealName, subject, body, file: cimFile });
      if (result.success) {
        if (buyer.id) {
          await fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ndaStatus: 'signed', cimStatus: 'sent' }) });
          await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'cim_sent', details: buyer.email }) });
        }
        setBuyers(prev => prev.map((b, idx) => idx === i ? { ...b, ndaStatus: 'signed', cimStatus: 'sent' } : b));
        showToast(`CIM delivered to ${buyer.name}`, true);
      } else {
        showToast(`Failed to send CIM to ${buyer.name}: ${result.error}`, false);
      }
    } else {
      const { subject, body } = resolveTemplate('thankyou', buyer.name);
      const result = await sendViaZoho({ emailType: 'thankyou', buyer, dealName, subject, body, file: null });
      if (result.success) {
        if (buyer.id) {
          await fetch(`/api/buyers/${buyer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ndaStatus: 'declined' }) });
          await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, buyerId: buyer.id, action: 'nda_declined', details: buyer.email }) });
        }
        showToast(`Thank-you email sent to ${buyer.name}`, true);
      } else {
        showToast(`Failed to send thank-you to ${buyer.name}: ${result.error}`, false);
      }
      setBuyers(prev => prev.map((b, idx) => idx === i ? { ...b, ndaStatus: 'declined' } : b));
    }

    setBuyerLoading(prev => ({ ...prev, [i]: false }));
  };

  const resolveTemplate = (type: keyof typeof templates, bName?: string) => {
    const t = templates[type];
    const replace = (s: string) => s
      .replace(/\[Deal Name\]/g, dealName || 'the deal')
      .replace(/\[Buyer Name\]/g, bName || '[Buyer Name]')
      .replace(/\[Signature\]/g, company.signature || '');
    return { subject: replace(t.subject), body: replace(t.body) };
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

  const Spinner = ({ light = false }: { light?: boolean }) => (
    <span style={{
      width: 13, height: 13, display: 'inline-block',
      border: `2px solid ${light ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.15)'}`,
      borderTop: `2px solid ${light ? '#fff' : COLORS.navy}`,
      borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0,
    }} />
  );

  const NavBtn = ({ id, label, onClick }: { id: string; label: string; onClick: () => void }) => (
    <button
      onClick={onClick}
      onMouseEnter={() => setHoveredNav(id)}
      onMouseLeave={() => setHoveredNav(null)}
      style={{
        background: hoveredNav === id ? COLORS.navyMid : 'transparent',
        border: `1px solid ${hoveredNav === id ? COLORS.accentLight : '#214179'}`,
        borderRadius: 6,
        padding: hoveredNav === id ? '7px 16px' : '6px 14px',
        fontSize: 12,
        cursor: 'pointer',
        color: hoveredNav === id ? '#fff' : '#a0b4cc',
        fontWeight: hoveredNav === id ? 600 : 400,
        transition: 'all 0.15s ease',
        transform: hoveredNav === id ? 'scale(1.04)' : 'scale(1)',
        letterSpacing: 0.3,
      }}>
      {label}
    </button>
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
      const labels: Record<string, string> = { teaser: 'Teaser Outreach', nda: 'NDA Request', cim: 'CIM Delivery', thankyou: 'Thank You' };
      const icons: Record<string, string> = { teaser: '📤', nda: '🤝', cim: '📋', thankyou: '🙏' };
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
              <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>From:</strong> Ardent Advisory Group &lt;deals@ardentadvisory.com&gt;</div>
              {buyer && <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>To:</strong> {buyer.name} &lt;{buyer.email}&gt;</div>}
              <div style={{ fontSize: 12, color: COLORS.text }}><strong>Subject:</strong> {resolved.subject}</div>
            </div>
            <div style={{ background: COLORS.white, borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, fontSize: 13, color: COLORS.text, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1rem' }}>
              {resolved.body}
            </div>
            {modal.emailType !== 'thankyou' && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>📎</span>
                <span>
                  {modal.emailType === 'teaser' && (teaserFile?.name || activeDeal?.teaserFile || 'Teaser.pdf')}
                  {modal.emailType === 'nda' && (ndaFile?.name || activeDeal?.ndaFile || 'NDA.pdf')}
                  {modal.emailType === 'cim' && (cimFile?.name || activeDeal?.cimFile || 'CIM.pdf')}
                </span>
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
              <button onClick={() => setModal(null)} style={{ background: COLORS.red, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Retry</button>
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

    if (modal.type === 'crm_picker') {
      const addSelected = () => {
        const toAdd = crmContacts
          .filter(c => crmSelected.has(c.email) && c.email)
          .filter(c => !buyers.some(b => b.email === c.email))
          .map(c => ({ name: c.name, email: c.email, company: c.company, teaserStatus: 'pending' as const, ndaStatus: 'none' as const, cimStatus: 'none' as const, zohoRecordId: c.id, zohoModule: c.module }));
        setBuyers(prev => [...prev, ...toAdd]);
        setCrmSelected(new Set());
        if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current);
        setModal(null);
      };

      const handleCrmSearch = (val: string) => {
        setCrmSearch(val);
        if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current);
        crmDebounceRef.current = setTimeout(() => loadCrmContacts(1, val, false), 400);
      };

      const toggleSelect = (email: string) => {
        setCrmSelected(prev => {
          const next = new Set(prev);
          next.has(email) ? next.delete(email) : next.add(email);
          return next;
        });
      };

      return (
        <div style={overlayStyle} onClick={() => { if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current); setModal(null); }}>
          <div style={{ ...boxStyle, maxWidth: 600 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Add from CRM</div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>Select contacts from Zoho CRM</div>
              </div>
              <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8 }}>✕</button>
            </div>

            <input
              value={crmSearch}
              onChange={e => handleCrmSearch(e.target.value)}
              placeholder="Search by name, email, or company…"
              style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', marginBottom: '0.75rem', boxSizing: 'border-box' }}
            />

            <div style={{ maxHeight: 340, overflowY: 'auto', border: `1px solid ${COLORS.border}`, borderRadius: 10, marginBottom: '0.75rem' }}>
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

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: COLORS.muted }}>{crmSelected.size > 0 ? `${crmSelected.size} selected` : 'No contacts selected'}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>Cancel</button>
                <button onClick={addSelected} disabled={crmSelected.size === 0} style={{ background: crmSelected.size > 0 ? COLORS.accent : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: crmSelected.size > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                  Add {crmSelected.size > 0 ? crmSelected.size : ''} Selected
                </button>
              </div>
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
          <NavBtn id="back" label="← Deals" onClick={() => setView('dashboard')} />
          <span style={{ color: '#6b8cba', fontSize: 12 }}>/ {dealName || 'New Deal'}</span>
        </>
      ) : (
        <NavBtn id="deals" label="All Deals" onClick={() => setView('dashboard')} />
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

        <NavBtn id="contacts" label="👤 Contacts" onClick={() => window.location.href = '/contacts'} />
        <NavBtn id="settings" label="⚙ Settings" onClick={() => window.location.href = '/settings'} />
        <NavBtn id="newdeal" label="+ New Deal" onClick={openNewDeal} />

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
        <ModalOverlay />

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
              const interested = deal.buyers.filter(b => b.teaserStatus === 'interested').length;
              const ndaSigned = deal.buyers.filter(b => b.ndaStatus === 'signed').length;
              const isHovered = hoveredDeal === deal.id;

              return (
                <div key={deal.id}
                  onMouseEnter={() => setHoveredDeal(deal.id)}
                  onMouseLeave={() => setHoveredDeal(null)}
                  style={{
                    background: COLORS.white,
                    border: `1px solid ${isHovered ? '#c7d4e8' : COLORS.border}`,
                    borderRadius: 14,
                    padding: '1.25rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    transform: isHovered ? 'translateY(-3px)' : 'translateY(0)',
                    boxShadow: isHovered ? '0 12px 40px rgba(10,31,61,0.12)' : '0 1px 4px rgba(0,0,0,0.05)',
                    position: 'relative',
                    overflow: 'hidden',
                  }}>

                  {/* Top accent line */}
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: cfg.color, borderRadius: '14px 14px 0 0', opacity: 0.7 }} />

                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12, marginTop: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 42, height: 42, borderRadius: 10, background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>
                        {deal.name[0]}
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.navy, lineHeight: 1.2 }}>{deal.name}</div>
                        <div style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>{deal.createdAt} · {deal.buyers.length} buyers</div>
                      </div>
                    </div>
                    <span style={{ fontSize: 10, background: cfg.bg, color: cfg.color, padding: '3px 8px', borderRadius: 20, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, flexShrink: 0 }}>
                      {cfg.label}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div style={{ background: '#f1f5f9', borderRadius: 4, height: 5, marginBottom: 12, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${cfg.pct}%`, background: cfg.color, borderRadius: 4, transition: 'width 0.5s ease', opacity: 0.8 }} />
                  </div>

                  {/* Buyer stats */}
                  <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
                    {deal.buyers.length === 0 && <span style={{ fontSize: 11, color: COLORS.muted }}>No buyers added yet</span>}
                    {interested > 0 && <span style={{ fontSize: 11, background: '#dbeafe', color: '#1e40af', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>👀 {interested} interested</span>}
                    {ndaSigned > 0 && <span style={{ fontSize: 11, background: '#d1fae5', color: '#065f46', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>✍️ {ndaSigned} NDA signed</span>}
                    {cimsSent > 0 && <span style={{ fontSize: 11, background: '#ede9fe', color: '#5b21b6', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>📋 {cimsSent} CIM sent</span>}
                    {deal.teaserFile && <span style={{ fontSize: 11, background: '#f0fdf4', color: '#166534', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>📎 Teaser ready</span>}
                  </div>

                  {/* Action buttons */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => openExistingDeal(deal)}
                      style={{
                        flex: 1, fontSize: 12, padding: '8px', borderRadius: 8, cursor: 'pointer',
                        border: `1px solid ${COLORS.navy}`, background: isHovered ? COLORS.navy : 'transparent',
                        color: isHovered ? '#fff' : COLORS.navy, fontWeight: 600, transition: 'all 0.15s ease',
                      }}>
                      Open Deal
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); deleteDeal(deal.id); }}
                      style={{
                        fontSize: 12, padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                        border: '1px solid #fecaca', background: isHovered ? '#fef2f2' : 'transparent',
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
              onMouseEnter={() => setHoveredDeal(-1)}
              onMouseLeave={() => setHoveredDeal(null)}
              style={{
                background: hoveredDeal === -1 ? '#f8faff' : COLORS.white,
                border: `2px dashed ${hoveredDeal === -1 ? COLORS.accent : '#cbd5e1'}`,
                borderRadius: 14, padding: '1.25rem',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                transform: hoveredDeal === -1 ? 'translateY(-3px)' : 'translateY(0)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                minHeight: 180, gap: 10,
              }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: hoveredDeal === -1 ? '#dbeafe' : '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, transition: 'all 0.2s' }}>+</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: hoveredDeal === -1 ? COLORS.accent : COLORS.muted }}>New Deal</div>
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
      <ModalOverlay />
      <div style={{ maxWidth: 860, margin: '0 auto', padding: '2rem 1.5rem' }}>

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
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: COLORS.red }}>*</span></label>
                <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
                  style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
              </div>
              {[
                { label: 'Teaser CIM', sublabel: 'Sent to all buyers in initial outreach', id: 'teaser-input', file: teaserFile, setter: setTeaserFile, icon: '📄', existing: activeDeal?.teaserFile },
                { label: 'NDA Template', sublabel: 'Sent to interested buyers', id: 'nda-input', file: ndaFile, setter: setNdaFile, icon: '🤝', existing: activeDeal?.ndaFile },
                { label: 'Full CIM', sublabel: 'Sent only after NDA is signed', id: 'cim-input', file: cimFile, setter: setCimFile, icon: '📋', existing: activeDeal?.cimFile },
              ].map(doc => (
                <div key={doc.id} style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                    {doc.label} <span style={{ color: COLORS.red }}>*</span>
                    <span style={{ fontSize: 11, color: COLORS.muted, fontWeight: 400, marginLeft: 6 }}>{doc.sublabel}</span>
                  </label>
                  <div onClick={() => document.getElementById(doc.id)?.click()}
                    style={{ border: `2px dashed ${doc.file || doc.existing ? COLORS.green : '#cbd5e1'}`, borderRadius: 10, padding: '14px 16px', cursor: 'pointer', background: doc.file || doc.existing ? '#f0fdf4' : '#fafafa', transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 22 }}>{doc.file || doc.existing ? '✅' : doc.icon}</span>
                    <div>
                      <div style={{ fontSize: 13, color: doc.file || doc.existing ? '#166534' : COLORS.muted, fontWeight: doc.file || doc.existing ? 600 : 400 }}>
                        {doc.file ? doc.file.name : doc.existing ? doc.existing : `Click to upload ${doc.label} (PDF)`}
                      </div>
                      {!doc.file && !doc.existing && <div style={{ fontSize: 11, color: '#94a3b8' }}>PDF, DOC, or DOCX</div>}
                    </div>
                    <input id={doc.id} type="file" accept=".pdf,.doc,.docx" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; if (f) doc.setter(f); e.target.value = ''; }} />
                  </div>
                </div>
              ))}
              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 14px', marginBottom: '1.25rem', fontSize: 12, color: '#92400e' }}>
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
          {step === 1 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>👥</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Add Buyers</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>Add potential buyers who will receive the teaser</div>
                  </div>
                </div>
                <button
                  onClick={() => { setCrmSearch(''); setCrmSelected(new Set()); setModal({ type: 'crm_picker' }); loadCrmContacts(1, '', false); }}
                  style={{ fontSize: 12, padding: '8px 14px', borderRadius: 8, border: `1px solid ${COLORS.accent}`, background: '#eff6ff', color: COLORS.accent, cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  👤 Add from CRM
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {buyers.length === 0 && <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 0' }}>No buyers added yet.</div>}
                {buyers.map((b, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 10, padding: '10px 14px', border: `1px solid ${COLORS.border}` }}>
                    <div style={{ width: 34, height: 34, borderRadius: 8, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy }}>{b.name}</div>
                      <div style={{ fontSize: 11, color: COLORS.muted }}>{b.company} · {b.email}</div>
                    </div>
                    <button onClick={() => setBuyers(buyers.filter((_, j) => j !== i))} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 16 }}>✕</button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, marginBottom: '1.25rem' }}>
                {[
                  { value: buyerName, setter: setBuyerName, placeholder: 'Full name' },
                  { value: buyerCompany, setter: setBuyerCompany, placeholder: 'Company' },
                  { value: buyerEmail, setter: setBuyerEmail, placeholder: 'Email' },
                ].map((f, i) => (
                  <input key={i} value={f.value} onChange={e => f.setter(e.target.value)} placeholder={f.placeholder}
                    onKeyDown={e => e.key === 'Enter' && addBuyer()}
                    style={{ fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
                ))}
                <button onClick={addBuyer} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>+ Add</button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button onClick={() => setStep(0)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => setStep(2)} disabled={buyers.length === 0}
                  style={{ background: buyers.length > 0 ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                  Review & Send →
                </button>
              </div>
            </div>
          )}

          {/* Step 2 — Send Teaser */}
          {step === 2 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📤</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Send Teaser</div>
                    <div style={{ fontSize: 12, color: COLORS.muted }}>Review before sending to {buyers.length} buyers via Zoho</div>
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
                {buyers.length + quotaToday > 100 && <span style={{ fontWeight: 600 }}>Sending {buyers.length} would exceed the daily limit</span>}
              </div>
              <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, marginBottom: '1rem' }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>Email summary</div>
                <div style={{ fontSize: 12, color: COLORS.text, lineHeight: 1.8 }}>
                  <div><strong>Subject:</strong> {resolveTemplate('teaser').subject}</div>
                  <div><strong>Attachment:</strong> 📎 {teaserFile?.name || activeDeal?.teaserFile}</div>
                  <div><strong>Recipients:</strong> {buyers.length} buyers</div>
                </div>
              </div>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#166534', lineHeight: 1.8 }}>
                <strong>After sending:</strong><br />
                👀 Buyer interested → NDA sent for review<br />
                ❌ Not interested → Thank-you email sent automatically
              </div>
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, marginBottom: 8 }}>Sending to:</div>
                {buyers.map((b, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: COLORS.text, padding: '6px 0', borderBottom: i < buyers.length - 1 ? `1px solid #f1f5f9` : 'none' }}>
                    <div style={{ width: 26, height: 26, borderRadius: 6, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                    <span style={{ fontWeight: 600 }}>{b.name}</span>
                    <span style={{ color: COLORS.muted }}>{b.company}</span>
                    <span style={{ color: '#cbd5e1' }}>·</span>
                    <span style={{ color: COLORS.muted }}>{b.email}</span>
                    <button onClick={() => setModal({ type: 'email_preview', emailType: 'teaser', buyerIndex: i })}
                      style={{ marginLeft: 'auto', fontSize: 11, padding: '3px 8px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.muted }}>Preview</button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button onClick={() => setStep(1)} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
                <button onClick={() => setModal({ type: 'send_confirm', count: buyers.length })}
                  style={{ background: COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
                  Send Teaser to {buyers.length} Buyers →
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
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: '1.25rem' }}>
                {[
                  { label: 'Sent', value: teaserSentCount, color: '#1d4ed8', bg: '#dbeafe' },
                  { label: 'Interested', value: interestedCount, color: '#6d28d9', bg: '#ede9fe' },
                  { label: 'NDA Signed', value: ndaSignedCount, color: '#065f46', bg: '#d1fae5' },
                  { label: 'CIM Sent', value: cimSentCount, color: '#065f46', bg: '#a7f3d0' },
                ].map(s => (
                  <div key={s.label} style={{ background: s.bg, borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: s.color, marginBottom: 3, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ background: '#f8fafc', border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: COLORS.text, lineHeight: 1.9 }}>
                <strong>Automated via Zoho:</strong> 👀 Interested → NDA sent · ✍️ Signed → CIM sent · ❌ Declined → Thank-you sent
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: '1.25rem' }}>
                {buyers.map((b, i) => (
                  <div key={i} style={{ background: '#f8fafc', borderRadius: 12, border: `1px solid ${COLORS.border}`, padding: '14px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                      <div style={{ width: 34, height: 34, borderRadius: 8, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.navy }}>{b.name}</div>
                        <div style={{ fontSize: 11, color: COLORS.muted }}>{b.company} · {b.email}</div>
                      </div>
                      {b.cimStatus === 'sent' && <span style={{ fontSize: 11, background: '#d1fae5', color: '#065f46', padding: '3px 9px', borderRadius: 20, fontWeight: 700 }}>✅ CIM Delivered</span>}
                      {b.teaserStatus === 'not_interested' && <span style={{ fontSize: 11, background: '#fef2f2', color: '#991b1b', padding: '3px 9px', borderRadius: 20, fontWeight: 700 }}>❌ Passed</span>}
                      {b.ndaStatus === 'declined' && <span style={{ fontSize: 11, background: '#fef2f2', color: '#991b1b', padding: '3px 9px', borderRadius: 20, fontWeight: 700 }}>❌ NDA Declined</span>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: b.teaserStatus === 'interested' ? 8 : 0 }}>
                      <div style={{ fontSize: 11, color: COLORS.muted, width: 72, flexShrink: 0, fontWeight: 600 }}>Teaser</div>
                      {b.teaserStatus === 'sent' ? (
                        buyerLoading[i] ? (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: COLORS.muted }}><Spinner />Sending email…</span>
                        ) : (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button onClick={() => setTeaserResponse(i, 'interested')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text }}>👀 Interested</button>
                            <button onClick={() => setTeaserResponse(i, 'not_interested')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text }}>✕ Not Interested</button>
                          </div>
                        )
                      ) : b.teaserStatus === 'interested' ? (
                        <span style={{ fontSize: 11, background: '#dbeafe', color: '#1e40af', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>👀 Interested — NDA sent</span>
                      ) : b.teaserStatus === 'not_interested' ? (
                        <span style={{ fontSize: 11, background: '#fef2f2', color: '#991b1b', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>Not interested</span>
                      ) : (
                        <span style={{ fontSize: 11, color: COLORS.muted }}>Awaiting response</span>
                      )}
                    </div>
                    {b.teaserStatus === 'interested' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ fontSize: 11, color: COLORS.muted, width: 72, flexShrink: 0, fontWeight: 600 }}>NDA</div>
                        {b.ndaStatus === 'sent' ? (
                          buyerLoading[i] ? (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: COLORS.muted }}><Spinner />Sending email…</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button onClick={() => setNdaResponse(i, 'signed')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text }}>✍️ NDA Signed</button>
                              <button onClick={() => setNdaResponse(i, 'declined')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${COLORS.border}`, background: COLORS.white, color: COLORS.text }}>✕ Declined</button>
                            </div>
                          )
                        ) : b.ndaStatus === 'signed' ? (
                          <span style={{ fontSize: 11, background: '#d1fae5', color: '#065f46', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>✍️ Signed — CIM sent</span>
                        ) : b.ndaStatus === 'declined' ? (
                          <span style={{ fontSize: 11, background: '#fef2f2', color: '#991b1b', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>Declined</span>
                        ) : (
                          <span style={{ fontSize: 11, color: COLORS.muted }}>NDA sent — awaiting signature</span>
                        )}
                      </div>
                    )}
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: '1.25rem' }}>
                {[
                  { label: 'Buyers', value: buyers.length, bg: '#f8fafc', color: COLORS.navy },
                  { label: 'Sent', value: teaserSentCount, bg: '#dbeafe', color: '#1d4ed8' },
                  { label: 'Interested', value: interestedCount, bg: '#ede9fe', color: '#6d28d9' },
                  { label: 'NDA Signed', value: ndaSignedCount, bg: '#d1fae5', color: '#065f46' },
                  { label: 'CIMs Sent', value: cimSentCount, bg: '#a7f3d0', color: '#065f46' },
                ].map(s => (
                  <div key={s.label} style={{ background: s.bg, borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: s.color, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, marginBottom: '1.25rem' }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>Activity log</div>
                {buyers.length === 0 && <div style={{ fontSize: 12, color: COLORS.muted }}>No activity yet.</div>}
                {buyers.map((b, i) => (
                  <div key={i} style={{ fontSize: 12, lineHeight: 2.2, color: COLORS.text, borderBottom: i < buyers.length - 1 ? '1px solid #f1f5f9' : 'none', padding: '2px 0' }}>
                    {b.cimStatus === 'sent' ? `✅ ${b.name} (${b.company}) — NDA signed, full CIM delivered` :
                      b.ndaStatus === 'declined' ? `❌ ${b.name} (${b.company}) — NDA declined, thank-you sent` :
                        b.ndaStatus === 'sent' ? `✍️ ${b.name} (${b.company}) — Interested, NDA sent` :
                          b.teaserStatus === 'not_interested' ? `❌ ${b.name} (${b.company}) — Not interested, thank-you sent` :
                            b.teaserStatus === 'sent' ? `📧 ${b.name} (${b.company}) — Teaser sent, awaiting response` :
                              `⏳ ${b.name} (${b.company}) — Pending`}
                  </div>
                ))}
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