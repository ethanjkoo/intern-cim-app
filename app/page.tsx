'use client';
import { useState } from 'react';
import { useTemplates } from './context/TemplatesContext';

type Buyer = {
  name: string;
  email: string;
  company: string;
  teaserStatus: 'pending' | 'sent' | 'interested' | 'not_interested';
  ndaStatus: 'none' | 'sent' | 'signed' | 'declined';
  cimStatus: 'none' | 'sent';
};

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

type EmailTemplate = {
  subject: string;
  body: string;
};

type Modal =
  | { type: 'email_preview'; emailType: 'teaser' | 'nda' | 'cim' | 'thankyou'; buyerIndex?: number }
  | { type: 'send_confirm'; count: number }
  | { type: 'send_success'; count: number }
  | { type: 'send_error' }
  | { type: 'email_templates' }
  | null;

export default function Home() {
  const [view, setView] = useState<'dashboard' | 'deal'>('dashboard');
  const [modal, setModal] = useState<Modal>(null);
  const zohoConnected = false; // will be true once Zoho API is wired in

  const [deals, setDeals] = useState<Deal[]>([
    {
      id: 1,
      name: 'Acme Manufacturing Co.',
      teaserFile: 'Acme_Teaser.pdf',
      cimFile: 'Acme_CIM.pdf',
      ndaFile: 'Acme_NDA.pdf',
      stage: 'nda',
      createdAt: 'Apr 1, 2026',
      buyers: [
        { name: 'John Smith', email: 'jsmith@peqfund.com', company: 'PE Quality Fund', teaserStatus: 'interested', ndaStatus: 'signed', cimStatus: 'sent' },
        { name: 'Sarah Lee', email: 'slee@capitalgroup.com', company: 'Capital Group', teaserStatus: 'interested', ndaStatus: 'sent', cimStatus: 'none' },
        { name: 'Mike Torres', email: 'mtorres@horizonpe.com', company: 'Horizon PE', teaserStatus: 'not_interested', ndaStatus: 'none', cimStatus: 'none' },
      ],
    },
    {
      id: 2,
      name: 'Riverstone Logistics',
      teaserFile: '',
      cimFile: '',
      ndaFile: '',
      stage: 'upload',
      createdAt: 'Apr 5, 2026',
      buyers: [],
    },
  ]);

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
  const [company, setCompany] = useState({
    name: 'Ardent Advisory Group',
    website: '',
    phone: '',
    address: '',
    signature: 'Best regards,\nArdent Advisory Group',
  });
  const [activeTemplate, setActiveTemplate] = useState<'teaser' | 'nda' | 'cim' | 'thankyou'>('teaser');

  const { templates, updateTemplate } = useTemplates();

  const steps = ['Upload Docs', 'Add Buyers', 'Send Teaser', 'NDA Tracking', 'Summary'];

  const stageLabels: Record<string, string> = { upload: 'Upload', outreach: 'Outreach', nda: 'NDA Tracking', complete: 'Complete' };
  const stageColors: Record<string, string> = { upload: '#fef3c7', outreach: '#e6f1fb', nda: '#f3e8ff', complete: '#f0f7ee' };
  const stageTextColors: Record<string, string> = { upload: '#92400e', outreach: '#185fa5', nda: '#6b21a8', complete: '#27500a' };

  const teaserSentCount = buyers.filter(b => b.teaserStatus !== 'pending').length;
  const interestedCount = buyers.filter(b => b.teaserStatus === 'interested').length;
  const ndaSignedCount = buyers.filter(b => b.ndaStatus === 'signed').length;
  const cimSentCount = buyers.filter(b => b.cimStatus === 'sent').length;
  const passedCount = buyers.filter(b => b.teaserStatus === 'not_interested' || b.ndaStatus === 'declined').length;

  const openNewDeal = () => {
    setActiveDeal(null); setStep(0); setDealName('');
    setTeaserFile(null); setCimFile(null); setNdaFile(null); setBuyers([]);
    setView('deal');
  };

  const openExistingDeal = (deal: Deal) => {
    setActiveDeal(deal); setDealName(deal.name); setBuyers(deal.buyers);
    const stageMap: Record<string, number> = { upload: 0, outreach: 2, nda: 3, complete: 4 };
    setStep(stageMap[deal.stage] || 0);
    setView('deal');
  };

  const saveDeal = () => {
    const stageMap: Record<number, Deal['stage']> = { 0: 'upload', 1: 'upload', 2: 'outreach', 3: 'nda', 4: 'complete' };
    if (activeDeal) {
      setDeals(prev => prev.map(d => d.id === activeDeal.id ? {
        ...d, name: dealName, buyers, stage: stageMap[step],
        teaserFile: teaserFile?.name || d.teaserFile,
        cimFile: cimFile?.name || d.cimFile,
        ndaFile: ndaFile?.name || d.ndaFile,
      } : d));
    } else {
      setDeals(prev => [...prev, {
        id: Date.now(), name: dealName || 'Untitled Deal',
        teaserFile: teaserFile?.name || '', cimFile: cimFile?.name || '', ndaFile: ndaFile?.name || '',
        stage: stageMap[step], buyers,
        createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      }]);
    }
    setView('dashboard');
  };

  const deleteDeal = (id: number) => {
    if (confirm('Delete this deal?')) setDeals(prev => prev.filter(d => d.id !== id));
  };

  const addBuyer = () => {
    if (!buyerName || !buyerEmail) return;
    setBuyers(prev => [...prev, { name: buyerName, email: buyerEmail, company: buyerCompany, teaserStatus: 'pending', ndaStatus: 'none', cimStatus: 'none' }]);
    setBuyerName(''); setBuyerEmail(''); setBuyerCompany('');
  };

  const sendTeaser = () => {
    setBuyers(prev => prev.map(b => ({ ...b, teaserStatus: 'sent' })));
    setModal({ type: 'send_success', count: buyers.length });
  };

  const setTeaserResponse = (i: number, response: 'interested' | 'not_interested') => {
    setBuyers(prev => prev.map((b, idx) => {
      if (idx !== i) return b;
      if (response === 'interested') return { ...b, teaserStatus: 'interested', ndaStatus: 'sent' };
      return { ...b, teaserStatus: 'not_interested' };
    }));
  };

  const setNdaResponse = (i: number, response: 'signed' | 'declined') => {
    setBuyers(prev => prev.map((b, idx) => {
      if (idx !== i) return b;
      if (response === 'signed') return { ...b, ndaStatus: 'signed', cimStatus: 'sent' };
      return { ...b, ndaStatus: 'declined' };
    }));
  };

  const resolveTemplate = (type: keyof typeof templates, buyerName?: string) => {
    const t = templates[type];
    const replace = (s: string) => s
      .replace(/\[Deal Name\]/g, dealName || 'the deal')
      .replace(/\[Buyer Name\]/g, buyerName || '[Buyer Name]')
      .replace(/\[Signature\]/g, company.signature || '');
    return { subject: replace(t.subject), body: replace(t.body) };
  };

  // ── MODALS ──
  const ModalOverlay = () => {
    if (!modal) return null;

    const overlayStyle: React.CSSProperties = {
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
    };
    const boxStyle: React.CSSProperties = {
      background: '#fff', borderRadius: 14, padding: '1.5rem',
      width: '100%', maxWidth: 560, maxHeight: '85vh', overflowY: 'auto',
      boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
    };

    // Email preview modal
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
                <span style={{ fontSize: 22 }}>{icons[modal.emailType]}</span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>{labels[modal.emailType]} Email</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>Preview of what buyers will receive</div>
                </div>
              </div>
              <button onClick={() => setModal(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 20, color: '#9ca3af' }}>✕</button>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', marginBottom: '1rem', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 12, color: '#374151', marginBottom: 4 }}><strong>From:</strong> Ardent Advisory Group &lt;deals@ardentadvisory.com&gt;</div>
              {buyer && <div style={{ fontSize: 12, color: '#374151', marginBottom: 4 }}><strong>To:</strong> {buyer.name} &lt;{buyer.email}&gt;</div>}
              <div style={{ fontSize: 12, color: '#374151' }}><strong>Subject:</strong> {resolved.subject}</div>
            </div>
            <div style={{ background: '#fff', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb', fontSize: 13, color: '#374151', lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1rem' }}>
              {resolved.body}
            </div>
            {modal.emailType !== 'thankyou' && (
              <div style={{ background: '#f0f7ee', border: '1px solid #c6e0b4', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#27500a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>📎</span>
                <span>
                  {modal.emailType === 'teaser' && (teaserFile?.name || activeDeal?.teaserFile || 'Teaser.pdf')}
                  {modal.emailType === 'nda' && (ndaFile?.name || activeDeal?.ndaFile || 'NDA.pdf')}
                  {modal.emailType === 'cim' && (cimFile?.name || activeDeal?.cimFile || 'CIM.pdf')}
                </span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setModal({ type: 'email_templates' })} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>✏️ Edit Template</button>
              <button onClick={() => setModal(null)} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Close</button>
            </div>
          </div>
        </div>
      );
    }

    // Send confirm modal
    if (modal.type === 'send_confirm') {
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={{ ...boxStyle, maxWidth: 400, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>📤</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#0f2548', marginBottom: 8 }}>Send teaser to {modal.count} buyers?</div>
            <div style={{ fontSize: 13, color: '#6b7280', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              This will send the teaser email and attachment to all {modal.count} buyers via Zoho. This cannot be undone.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => setModal(null)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>Cancel</button>
              <button onClick={() => { sendTeaser(); }} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Yes, Send Now</button>
            </div>
          </div>
        </div>
      );
    }

    // Send success modal
    if (modal.type === 'send_success') {
      return (
        <div style={overlayStyle}>
          <div style={{ ...boxStyle, maxWidth: 400, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>✅</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#0f2548', marginBottom: 8 }}>Teasers sent successfully!</div>
            <div style={{ fontSize: 13, color: '#6b7280', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              {modal.count} teaser email{modal.count > 1 ? 's were' : ' was'} sent via Zoho. You can now track responses in the next step.
            </div>
            <button onClick={() => { setModal(null); setStep(3); }} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 24px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
              Go to NDA Tracking →
            </button>
          </div>
        </div>
      );
    }

    // Send error modal
    if (modal.type === 'send_error') {
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={{ ...boxStyle, maxWidth: 400, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>❌</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#a32d2d', marginBottom: 8 }}>Failed to send emails</div>
            <div style={{ fontSize: 13, color: '#6b7280', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              Could not connect to Zoho. Please check your Zoho API credentials in settings and try again.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => setModal(null)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>Close</button>
              <button onClick={() => setModal(null)} style={{ background: '#a32d2d', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Retry</button>
            </div>
          </div>
        </div>
      );
    }

    // Email templates editor
    if (modal.type === 'email_templates') {
      return (
        <div style={overlayStyle} onClick={() => setModal(null)}>
          <div style={{ ...boxStyle, maxWidth: 400, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>✉️</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#0f2548', marginBottom: 8 }}>Edit Email Templates</div>
            <div style={{ fontSize: 13, color: '#6b7280', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              Email templates are managed in Settings. Changes apply to all deals.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => setModal(null)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>Cancel</button>
              <a href="/settings?tab=templates" style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600, textDecoration: 'none' }}>
                Go to Settings →
              </a>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  const Navbar = () => (
    <div style={{ background: '#0f2548', padding: '0 2rem', display: 'flex', alignItems: 'center', height: 56, gap: 12, position: 'sticky', top: 0, zIndex: 99 }}>
      <img src="/logo.png" alt="Ardent Advisory Group" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'contain' }} />
      <span style={{ color: '#fff', fontWeight: 600, fontSize: 15, letterSpacing: 0.3 }}>Ardent Advisory Group</span>
      {view === 'deal' ? (
        <>
          <span style={{ color: '#6b8cba', fontSize: 13 }}>/ <span style={{ cursor: 'pointer', textDecoration: 'underline' }} onClick={() => setView('dashboard')}>Deals</span></span>
          <span style={{ color: '#6b8cba', fontSize: 13 }}>/ {dealName || 'New Deal'}</span>
        </>
      ) : (
        <span style={{ color: '#6b8cba', fontSize: 13 }}>/ Deals</span>
      )}
      <a href="/settings" style={{ background: 'transparent', border: '1px solid #2a5298', borderRadius: 8, padding: '5px 12px', fontSize: 12, cursor: 'pointer', color: '#a0b4cc', textDecoration: 'none' }}>
        ⚙️ Settings
      </a>    
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
        {/* Zoho connection status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: zohoConnected ? '#1a4a2e' : '#3a1a1a', borderRadius: 20, padding: '4px 12px' }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: zohoConnected ? '#4ade80' : '#f87171' }} />
          <span style={{ fontSize: 11, color: zohoConnected ? '#4ade80' : '#f87171', fontWeight: 500 }}>
            {zohoConnected ? 'Zoho Connected' : 'Zoho Not Connected'}
          </span>
        </div>
        <button onClick={() => setModal({ type: 'email_templates' })} style={{ background: 'transparent', border: '1px solid #2a5298', borderRadius: 8, padding: '5px 12px', fontSize: 12, cursor: 'pointer', color: '#a0b4cc' }}>
          ✏️ Email Templates
        </button>
        <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#2a5298', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#fff', fontWeight: 600 }}>E</div>
        <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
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
      <main style={{ minHeight: '100vh', background: '#f4f6f9', fontFamily: "'Segoe UI', sans-serif" }}>
        <Navbar />
        <ModalOverlay />
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f2548', margin: 0 }}>Deal Dashboard</h1>
              <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>Manage all active CIM pipelines</p>
            </div>
            <button onClick={openNewDeal} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>+ New Deal</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: '1.75rem' }}>
            {[
              { label: 'Total Deals', value: totalDeals, bg: '#f8fafc', border: '#e5e7eb', color: '#0f2548' },
              { label: 'Active Deals', value: activeDeals, bg: '#e6f1fb', border: '#b5d4f4', color: '#185fa5' },
              { label: 'Total Buyers', value: totalBuyers, bg: '#f3e8ff', border: '#d8b4fe', color: '#6b21a8' },
              { label: 'CIMs Delivered', value: totalCims, bg: '#f0f7ee', border: '#c6e0b4', color: '#27500a' },
            ].map(s => (
              <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '14px 16px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: s.color, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>{s.label}</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#0f2548' }}>All Deals</span>
              <span style={{ fontSize: 12, color: '#9ca3af' }}>{deals.length} total</span>
            </div>
            {deals.length === 0 && (
              <div style={{ padding: '3rem', textAlign: 'center' }}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>📂</div>
                <div style={{ fontSize: 14, color: '#6b7280', marginBottom: 16 }}>No deals yet</div>
                <button onClick={openNewDeal} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>+ New Deal</button>
              </div>
            )}
            {deals.map((deal, i) => {
              const interested = deal.buyers.filter(b => b.teaserStatus === 'interested').length;
              const ndaSigned = deal.buyers.filter(b => b.ndaStatus === 'signed').length;
              const cimsSent = deal.buyers.filter(b => b.cimStatus === 'sent').length;
              return (
                <div key={deal.id} style={{ padding: '16px 20px', borderBottom: i < deals.length - 1 ? '1px solid #f3f4f6' : 'none', display: 'flex', alignItems: 'center', gap: 16 }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#fafafa')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{deal.name[0]}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#0f2548', marginBottom: 2 }}>{deal.name}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{deal.teaserFile ? `📎 ${deal.teaserFile}` : 'No teaser uploaded'} · {deal.buyers.length} buyers</div>
                  </div>
                  <span style={{ fontSize: 11, background: stageColors[deal.stage], color: stageTextColors[deal.stage], padding: '4px 10px', borderRadius: 20, fontWeight: 600, flexShrink: 0 }}>{stageLabels[deal.stage]}</span>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    {interested > 0 && <span style={{ fontSize: 11, background: '#e6f1fb', color: '#185fa5', padding: '3px 8px', borderRadius: 20 }}>👀 {interested} interested</span>}
                    {ndaSigned > 0 && <span style={{ fontSize: 11, background: '#f0f7ee', color: '#27500a', padding: '3px 8px', borderRadius: 20 }}>✍️ {ndaSigned} NDA signed</span>}
                    {cimsSent > 0 && <span style={{ fontSize: 11, background: '#f3e8ff', color: '#6b21a8', padding: '3px 8px', borderRadius: 20 }}>📄 {cimsSent} CIM sent</span>}
                  </div>
                  <div style={{ fontSize: 11, color: '#9ca3af', flexShrink: 0 }}>{deal.createdAt}</div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button onClick={() => openExistingDeal(deal)} style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#0f2548', fontWeight: 600 }}>Open</button>
                    <button onClick={() => deleteDeal(deal.id)} style={{ fontSize: 12, padding: '6px 10px', borderRadius: 8, cursor: 'pointer', border: '1px solid #fee2e2', background: '#fff', color: '#a32d2d' }}>✕</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    );
  }

  // ── DEAL VIEW ──
  return (
    <main style={{ minHeight: '100vh', background: '#f4f6f9', fontFamily: "'Segoe UI', sans-serif" }}>
      <Navbar />
      <ModalOverlay />
      <div style={{ maxWidth: 820, margin: '0 auto', padding: '2rem 1rem' }}>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f2548', margin: 0 }}>{dealName || 'New Deal'}</h1>
            <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>Manage your deal pipeline below.</p>
          </div>
          <button onClick={saveDeal} style={{ background: '#fff', color: '#0f2548', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>💾 Save & Exit</button>
        </div>

        {/* Steps */}
        <div style={{ display: 'flex', gap: 4, marginBottom: '1.75rem', alignItems: 'flex-end' }}>
          {steps.map((s, i) => {
            const active = i === step;
            const done = i < step;
            return (
              <div key={i} onClick={() => setStep(i)} style={{
                flex: 1, textAlign: 'center', padding: active ? '18px 6px 14px' : '10px 6px 10px',
                cursor: 'pointer', fontSize: active ? 13 : 11, fontWeight: active ? 700 : 400,
                background: active ? '#0f2548' : done ? '#f0f7ee' : '#fff',
                color: active ? '#fff' : done ? '#27500a' : '#6b7280',
                borderRadius: '8px 8px 0 0', border: `1px solid ${active ? '#0f2548' : '#e5e7eb'}`,
                borderBottom: active ? 'none' : '1px solid #e5e7eb',
                boxShadow: active ? '0 -3px 10px rgba(15,37,72,0.15)' : 'none',
                transition: 'all 0.2s', userSelect: 'none',
              }}>
                <div style={{ fontSize: active ? 22 : 15, marginBottom: 4 }}>{done ? '✓' : ['📁', '👥', '📤', '🤝', '📊'][i]}</div>
                {s}
              </div>
            );
          })}
        </div>

        {/* Step 0 — Upload Docs */}
        {step === 0 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📁</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Upload Documents</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Upload your Teaser, NDA, and full CIM documents</div>
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: 12, color: '#374151', fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: '#a32d2d' }}>*</span></label>
              <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
                style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa', color: '#374151' }} />
            </div>

            {[
              { label: 'Teaser CIM', sublabel: 'Sent to all buyers in the initial outreach', id: 'teaser-input', file: teaserFile, setter: setTeaserFile, icon: '📄', existing: activeDeal?.teaserFile },
              { label: 'NDA Template', sublabel: 'Sent to interested buyers automatically', id: 'nda-input', file: ndaFile, setter: setNdaFile, icon: '🤝', existing: activeDeal?.ndaFile },
              { label: 'Full CIM', sublabel: 'Sent only after NDA is signed', id: 'cim-input', file: cimFile, setter: setCimFile, icon: '📋', existing: activeDeal?.cimFile },
            ].map(doc => (
              <div key={doc.id} style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: 12, color: '#374151', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                  {doc.label} <span style={{ color: '#a32d2d' }}>*</span>
                  <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400, marginLeft: 6 }}>{doc.sublabel}</span>
                </label>
                <div onClick={() => document.getElementById(doc.id)?.click()}
                  style={{ border: `2px dashed ${doc.file || doc.existing ? '#639922' : '#d1d5db'}`, borderRadius: 8, padding: '14px 16px', cursor: 'pointer', background: doc.file || doc.existing ? '#f0f7ee' : '#fafafa', transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 22 }}>{doc.file || doc.existing ? '✅' : doc.icon}</span>
                  <div>
                    <div style={{ fontSize: 13, color: doc.file || doc.existing ? '#27500a' : '#6b7280', fontWeight: doc.file || doc.existing ? 600 : 400 }}>
                      {doc.file ? doc.file.name : doc.existing ? doc.existing : `Click to upload ${doc.label} (PDF)`}
                    </div>
                    {!doc.file && !doc.existing && <div style={{ fontSize: 11, color: '#9ca3af' }}>PDF, DOC, or DOCX</div>}
                  </div>
                  <input id={doc.id} type="file" accept=".pdf,.doc,.docx" style={{ display: 'none' }}
                    onChange={e => { const f = e.target.files?.[0]; if (f) doc.setter(f); e.target.value = ''; }} />
                </div>
              </div>
            ))}

            <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 14px', marginBottom: '1.25rem', fontSize: 12, color: '#92400e' }}>
              🔒 Documents are only sent to buyers when you explicitly trigger it — nothing is sent automatically without your approval
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setStep(1)} disabled={!dealName || (!teaserFile && !activeDeal?.teaserFile) || (!cimFile && !activeDeal?.cimFile) || (!ndaFile && !activeDeal?.ndaFile)}
                style={{ background: dealName && (teaserFile || activeDeal?.teaserFile) && (cimFile || activeDeal?.cimFile) && (ndaFile || activeDeal?.ndaFile) ? '#0f2548' : '#d1d5db', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Add Buyers →
              </button>
            </div>
          </div>
        )}

        {/* Step 1 — Add Buyers */}
        {step === 1 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>👥</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Add Buyers</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Add all potential buyers who will receive the teaser</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
              {buyers.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af', padding: '8px 0' }}>No buyers added yet.</div>}
              {buyers.map((b, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 8, padding: '10px 12px', border: '1px solid #e5e7eb' }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f2548' }}>{b.name}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>{b.company} · {b.email}</div>
                  </div>
                  <button onClick={() => setBuyers(buyers.filter((_, j) => j !== i))} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 16 }}>✕</button>
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, marginBottom: '1.25rem' }}>
              <input value={buyerName} onChange={e => setBuyerName(e.target.value)} placeholder="Full name"
                style={{ fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa', color: '#374151' }} />
              <input value={buyerCompany} onChange={e => setBuyerCompany(e.target.value)} placeholder="Company"
                style={{ fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa', color: '#374151' }} />
              <input value={buyerEmail} onChange={e => setBuyerEmail(e.target.value)} placeholder="Email" onKeyDown={e => e.key === 'Enter' && addBuyer()}
                style={{ fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa', color: '#374151' }} />
              <button onClick={addBuyer} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>+ Add</button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(0)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={() => setStep(2)} disabled={buyers.length === 0}
                style={{ background: buyers.length > 0 ? '#0f2548' : '#d1d5db', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                Review & Send →
              </button>
            </div>
          </div>
        )}

        {/* Step 2 — Send Teaser */}
        {step === 2 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📤</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Send Teaser</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>Review before sending to all {buyers.length} buyers via Zoho</div>
                </div>
              </div>
              <button onClick={() => setModal({ type: 'email_preview', emailType: 'teaser' })}
                style={{ fontSize: 12, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#0f2548' }}>
                👁 Preview Email
              </button>
            </div>

            {/* Zoho warning if not connected */}
            {!zohoConnected && (
              <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#a32d2d', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>⚠️</span>
                <span>Zoho is not connected. Emails will not actually send until Zoho API credentials are configured.</span>
              </div>
            )}

            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb', marginBottom: '1rem' }}>
              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Email summary</div>
              <div style={{ fontSize: 12, color: '#374151', lineHeight: 1.8 }}>
                <div><strong>Subject:</strong> {resolveTemplate('teaser').subject}</div>
                <div><strong>Attachment:</strong> 📎 {teaserFile?.name || activeDeal?.teaserFile}</div>
                <div><strong>Recipients:</strong> {buyers.length} buyers</div>
              </div>
            </div>

            <div style={{ background: '#f0f7ee', border: '1px solid #c6e0b4', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#27500a', lineHeight: 1.8 }}>
              <strong>What happens after sending:</strong><br />
              👀 Buyer replies interested → NDA sent automatically<br />
              ❌ Buyer replies not interested → Thank-you email sent automatically
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 8 }}>Sending to:</div>
              {buyers.map((b, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#374151', padding: '4px 0', borderBottom: i < buyers.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                  <span style={{ fontWeight: 600 }}>{b.name}</span>
                  <span style={{ color: '#9ca3af' }}>{b.company}</span>
                  <span style={{ color: '#9ca3af' }}>·</span>
                  <span style={{ color: '#6b7280' }}>{b.email}</span>
                  <button onClick={() => setModal({ type: 'email_preview', emailType: 'teaser', buyerIndex: i })}
                    style={{ marginLeft: 'auto', fontSize: 11, padding: '3px 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#6b7280' }}>Preview</button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(1)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={() => setModal({ type: 'send_confirm', count: buyers.length })}
                style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
                Send Teaser to {buyers.length} Buyers →
              </button>
            </div>
          </div>
        )}

        {/* Step 3 — NDA Tracking */}
        {step === 3 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🤝</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Response & NDA Tracking</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Track buyer responses — emails trigger automatically via Zoho</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: '1.25rem' }}>
              {[
                { label: 'Teaser Sent', value: teaserSentCount, color: '#185fa5', bg: '#e6f1fb' },
                { label: 'Interested', value: interestedCount, color: '#6b21a8', bg: '#f3e8ff' },
                { label: 'NDA Signed', value: ndaSignedCount, color: '#27500a', bg: '#f0f7ee' },
                { label: 'CIM Sent', value: cimSentCount, color: '#065f46', bg: '#d1fae5' },
              ].map(s => (
                <div key={s.label} style={{ background: s.bg, borderRadius: 8, padding: '10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: s.color, marginBottom: 2, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>{s.label}</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
                </div>
              ))}
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#374151', lineHeight: 1.8 }}>
              <strong>Automated via Zoho:</strong><br />
              👀 Interested → NDA email + attachment sent automatically<br />
              ✍️ NDA signed → Full CIM delivered automatically<br />
              ❌ Not interested or NDA declined → Thank-you email sent automatically
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: '1.25rem' }}>
              {buyers.map((b, i) => (
                <div key={i} style={{ background: '#f8fafc', borderRadius: 10, border: '1px solid #e5e7eb', padding: '12px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#0f2548' }}>{b.name}</div>
                      <div style={{ fontSize: 11, color: '#6b7280' }}>{b.company} · {b.email}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {b.cimStatus === 'sent' && <span style={{ fontSize: 11, background: '#d1fae5', color: '#065f46', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>✅ CIM Delivered</span>}
                      {b.teaserStatus === 'not_interested' && <span style={{ fontSize: 11, background: '#fef2f2', color: '#a32d2d', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>❌ Passed</span>}
                      {b.ndaStatus === 'declined' && <span style={{ fontSize: 11, background: '#fef2f2', color: '#a32d2d', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>❌ NDA Declined</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: b.teaserStatus === 'interested' ? 8 : 0 }}>
                    <div style={{ fontSize: 11, color: '#9ca3af', width: 80, flexShrink: 0 }}>Teaser</div>
                    {b.teaserStatus === 'sent' ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => setTeaserResponse(i, 'interested')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#374151' }}>👀 Interested</button>
                        <button onClick={() => setTeaserResponse(i, 'not_interested')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#374151' }}>✕ Not Interested</button>
                      </div>
                    ) : b.teaserStatus === 'interested' ? (
                      <span style={{ fontSize: 11, background: '#e6f1fb', color: '#185fa5', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>👀 Interested — NDA sent via Zoho</span>
                    ) : b.teaserStatus === 'not_interested' ? (
                      <span style={{ fontSize: 11, background: '#fef2f2', color: '#a32d2d', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>Not interested — Thank-you sent via Zoho</span>
                    ) : (
                      <span style={{ fontSize: 11, color: '#9ca3af' }}>Awaiting response</span>
                    )}
                  </div>

                  {b.teaserStatus === 'interested' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 11, color: '#9ca3af', width: 80, flexShrink: 0 }}>NDA</div>
                      {b.ndaStatus === 'sent' ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => setNdaResponse(i, 'signed')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#374151' }}>✍️ NDA Signed</button>
                          <button onClick={() => setNdaResponse(i, 'declined')} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', border: '1px solid #e5e7eb', background: '#fff', color: '#374151' }}>✕ Declined</button>
                        </div>
                      ) : b.ndaStatus === 'signed' ? (
                        <span style={{ fontSize: 11, background: '#f0f7ee', color: '#27500a', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>✍️ Signed — CIM sent via Zoho</span>
                      ) : b.ndaStatus === 'declined' ? (
                        <span style={{ fontSize: 11, background: '#fef2f2', color: '#a32d2d', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>Declined — Thank-you sent via Zoho</span>
                      ) : (
                        <span style={{ fontSize: 11, color: '#9ca3af' }}>NDA sent — awaiting signature</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(2)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={() => setStep(4)} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
            </div>
          </div>
        )}

        {/* Step 4 — Summary */}
        {step === 4 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📊</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Deal Summary</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>{dealName} — full pipeline overview</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: '1.25rem' }}>
              {[
                { label: 'Buyers', value: buyers.length, bg: '#f8fafc', color: '#0f2548' },
                { label: 'Teasers Sent', value: teaserSentCount, bg: '#e6f1fb', color: '#185fa5' },
                { label: 'Interested', value: interestedCount, bg: '#f3e8ff', color: '#6b21a8' },
                { label: 'NDA Signed', value: ndaSignedCount, bg: '#f0f7ee', color: '#27500a' },
                { label: 'CIMs Sent', value: cimSentCount, bg: '#d1fae5', color: '#065f46' },
              ].map(s => (
                <div key={s.label} style={{ background: s.bg, borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: s.color, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>{s.label}</div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: s.color }}>{s.value}</div>
                </div>
              ))}
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Activity log</div>
              {buyers.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>No activity yet.</div>}
              {buyers.map((b, i) => (
                <div key={i} style={{ fontSize: 12, lineHeight: 2.2, color: '#374151', borderBottom: i < buyers.length - 1 ? '1px solid #f3f4f6' : 'none', padding: '2px 0' }}>
                  {b.cimStatus === 'sent' ? `✅ ${b.name} (${b.company}) — NDA signed, full CIM delivered via Zoho` :
                    b.ndaStatus === 'declined' ? `❌ ${b.name} (${b.company}) — NDA declined, thank-you sent via Zoho` :
                      b.ndaStatus === 'sent' ? `✍️ ${b.name} (${b.company}) — Interested, NDA sent via Zoho` :
                        b.teaserStatus === 'not_interested' ? `❌ ${b.name} (${b.company}) — Not interested, thank-you sent via Zoho` :
                          b.teaserStatus === 'sent' ? `📧 ${b.name} (${b.company}) — Teaser sent, awaiting response` :
                            `⏳ ${b.name} (${b.company}) — Pending`}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(3)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={saveDeal} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Save & Back to Dashboard</button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        button:hover { opacity: 0.9; }
        input:focus, textarea:focus { border-color: #2a5298 !important; }
      `}</style>
    </main>
  );
}