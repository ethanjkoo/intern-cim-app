'use client';
import { useState } from 'react';

type Buyer = {
  name: string;
  email: string;
  status: string;
};

type CIM = Record<string, string>;

type Deal = {
  id: number;
  company: string;
  dealType: string;
  revenue: string;
  ebitda: string;
  stage: number;
  buyers: Buyer[];
  createdAt: string;
};

export default function Home() {
  const [view, setView] = useState<'dashboard' | 'deal'>('dashboard');
  const [deals, setDeals] = useState<Deal[]>([
    {
      id: 1,
      company: 'Example Co.',
      dealType: 'Full Acquisition',
      revenue: '$42M',
      ebitda: '$7.8M',
      stage: 3,
      createdAt: 'Apr 1, 2026',
      buyers: [
        { name: 'John Smith', email: 'jsmith@peqfund.com', status: 'cim_sent' },
        { name: 'Sarah Lee', email: 'slee@capitalgroup.com', status: 'pending' },
        { name: 'Mike Torres', email: 'mtorres@horizonpe.com', status: 'declined' },
      ],
    },
    {
      id: 2,
      company: 'Example Company 2',
      dealType: 'Majority Recapitalization',
      revenue: '$28M',
      ebitda: '$4.2M',
      stage: 1,
      createdAt: 'Apr 5, 2026',
      buyers: [],
    },
  ]);

  const [activeDealId, setActiveDealId] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [generating, setGenerating] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [cim, setCim] = useState<CIM>({
    company: '', dealType: '', revenue: '', ebitda: '', summary: '', highlights: '',
  });
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');

  const steps = ['Transcript', 'Teaser CIM', 'Go to Market', 'NDA Tracking', 'Summary'];

  const stageLabels = ['Transcript', 'Teaser CIM', 'Go to Market', 'NDA Tracking', 'Complete'];
  const stageColors = ['#fef3c7', '#e6f1fb', '#f3e8ff', '#f0f7ee', '#d1fae5'];
  const stageTextColors = ['#92400e', '#185fa5', '#6b21a8', '#27500a', '#065f46'];

  const openNewDeal = () => {
    setActiveDealId(null);
    setStep(0);
    setTranscript('');
    setCim({ company: '', dealType: '', revenue: '', ebitda: '', summary: '', highlights: '' });
    setBuyers([]);
    setView('deal');
  };

  const openExistingDeal = (deal: Deal) => {
    setActiveDealId(deal.id);
    setStep(deal.stage);
    setCim({
      company: deal.company,
      dealType: deal.dealType,
      revenue: deal.revenue,
      ebitda: deal.ebitda,
      summary: '',
      highlights: '',
    });
    setBuyers(deal.buyers);
    setView('deal');
  };

  const saveDeal = () => {
    if (activeDealId) {
      setDeals(prev => prev.map(d => d.id === activeDealId ? {
        ...d, stage: step, buyers, company: cim.company, dealType: cim.dealType, revenue: cim.revenue, ebitda: cim.ebitda,
      } : d));
    } else {
      const newDeal: Deal = {
        id: Date.now(),
        company: cim.company || 'Untitled Deal',
        dealType: cim.dealType || '—',
        revenue: cim.revenue || '—',
        ebitda: cim.ebitda || '—',
        stage: step,
        buyers,
        createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      };
      setDeals(prev => [...prev, newDeal]);
      setActiveDealId(newDeal.id);
    }
    setView('dashboard');
  };

  const deleteDeal = (id: number) => {
    if (confirm('Delete this deal?')) setDeals(prev => prev.filter(d => d.id !== id));
  };

  const mockGenerate = () => {
    if (!transcript.trim()) return;
    setGenerating(true);
    setTimeout(() => {
      setCim({
        company: 'Example Co.',
        dealType: 'Full Acquisition',
        revenue: '$42M',
        ebitda: '$7.8M',
        summary: 'Example Co. is a leading provider of precision-engineered components serving aerospace and defense markets. Founded in 1998, the company has grown to $42M in revenue with consistent 18% EBITDA margins.',
        highlights: '• Strong recurring revenue base (85% contract renewal rate)\n• Proprietary manufacturing processes with 12 active patents\n• Experienced management team with avg. 15 years tenure\n• Significant runway for geographic expansion',
      });
      setGenerating(false);
      setStep(1);
    }, 2500);
  };

  const addBuyer = () => {
    if (!buyerName || !buyerEmail) return;
    setBuyers(prev => [...prev, { name: buyerName, email: buyerEmail, status: 'pending' }]);
    setBuyerName('');
    setBuyerEmail('');
  };

  const setStatus = (i: number, status: string) => {
    setBuyers(prev => prev.map((b, idx) => idx === i ? { ...b, status } : b));
  };

  const Navbar = () => (
    <div style={{ background: '#0f2548', padding: '0 2rem', display: 'flex', alignItems: 'center', height: 56, gap: 12, position: 'sticky', top: 0, zIndex: 100 }}>
      <img src="/logo.png" alt="Ardent Advisory Group" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'contain' }} />
      <span style={{ color: '#fff', fontWeight: 600, fontSize: 15, letterSpacing: 0.3 }}>Ardent Advisory Group</span>
      {view === 'deal' && (
        <>
          <span style={{ color: '#6b8cba', fontSize: 13, marginLeft: 4 }}>
            / <span style={{ color: '#6b8cba', cursor: 'pointer', textDecoration: 'underline' }} onClick={() => setView('dashboard')}>Deals</span>
          </span>
          <span style={{ color: '#6b8cba', fontSize: 13 }}>/ {cim.company || 'New Deal'}</span>
        </>
      )}
      {view === 'dashboard' && <span style={{ color: '#6b8cba', fontSize: 13, marginLeft: 4 }}>/ Deals</span>}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#2a5298', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#fff', fontWeight: 600 }}>E</div>
        <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
      </div>
    </div>
  );

  // ── DASHBOARD VIEW ──
  if (view === 'dashboard') {
    const totalDeals = deals.length;
    const activeDeals = deals.filter(d => d.stage > 0 && d.stage < 4).length;
    const totalBuyers = deals.reduce((acc, d) => acc + d.buyers.length, 0);
    const cimsDelivered = deals.reduce((acc, d) => acc + d.buyers.filter(b => b.status === 'cim_sent').length, 0);

    return (
      <main style={{ minHeight: '100vh', background: '#f4f6f9', fontFamily: "'Segoe UI', sans-serif" }}>
        <Navbar />
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1rem' }}>

          {/* Header row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f2548', margin: 0 }}>Deal Dashboard</h1>
              <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>Manage all active CIM pipelines</p>
            </div>
            <button onClick={openNewDeal} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
              + New Deal
            </button>
          </div>

          {/* Stats row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: '1.75rem' }}>
            {[
              { label: 'Total Deals', value: totalDeals, bg: '#f8fafc', border: '#e5e7eb', color: '#0f2548' },
              { label: 'Active Deals', value: activeDeals, bg: '#e6f1fb', border: '#b5d4f4', color: '#185fa5' },
              { label: 'Total Buyers', value: totalBuyers, bg: '#f3e8ff', border: '#d8b4fe', color: '#6b21a8' },
              { label: 'CIMs Delivered', value: cimsDelivered, bg: '#f0f7ee', border: '#c6e0b4', color: '#27500a' },
            ].map(s => (
              <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '14px 16px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: s.color, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>{s.label}</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          {/* Deals table */}
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#0f2548' }}>All Deals</span>
              <span style={{ fontSize: 12, color: '#9ca3af' }}>{deals.length} total</span>
            </div>

            {deals.length === 0 && (
              <div style={{ padding: '3rem', textAlign: 'center' }}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>📂</div>
                <div style={{ fontSize: 14, color: '#6b7280', marginBottom: 4 }}>No deals yet</div>
                <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 16 }}>Click "New Deal" to get started</div>
                <button onClick={openNewDeal} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>+ New Deal</button>
              </div>
            )}

            {deals.map((deal, i) => {
              const cimsSent = deal.buyers.filter(b => b.status === 'cim_sent').length;
              const declined = deal.buyers.filter(b => b.status === 'declined').length;
              const pending = deal.buyers.filter(b => b.status === 'pending').length;
              return (
                <div key={deal.id} style={{ padding: '16px 20px', borderBottom: i < deals.length - 1 ? '1px solid #f3f4f6' : 'none', display: 'flex', alignItems: 'center', gap: 16, transition: 'background 0.15s' }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#fafafa')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>

                  {/* Avatar */}
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                    {deal.company[0]}
                  </div>

                  {/* Company info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#0f2548', marginBottom: 2 }}>{deal.company}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{deal.dealType} · {deal.revenue} revenue · {deal.ebitda} EBITDA</div>
                  </div>

                  {/* Stage badge */}
                  <div style={{ flexShrink: 0 }}>
                    <span style={{ fontSize: 11, background: stageColors[deal.stage], color: stageTextColors[deal.stage], padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>
                      {stageLabels[deal.stage]}
                    </span>
                  </div>

                  {/* Buyer pills */}
                  <div style={{ flexShrink: 0, display: 'flex', gap: 6 }}>
                    {deal.buyers.length === 0 ? (
                      <span style={{ fontSize: 11, color: '#9ca3af' }}>No buyers</span>
                    ) : (
                      <>
                        {cimsSent > 0 && <span style={{ fontSize: 11, background: '#f0f7ee', color: '#27500a', padding: '3px 8px', borderRadius: 20 }}>✓ {cimsSent} CIM sent</span>}
                        {pending > 0 && <span style={{ fontSize: 11, background: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: 20 }}>⏳ {pending} pending</span>}
                        {declined > 0 && <span style={{ fontSize: 11, background: '#fef2f2', color: '#a32d2d', padding: '3px 8px', borderRadius: 20 }}>✕ {declined} passed</span>}
                      </>
                    )}
                  </div>

                  {/* Date */}
                  <div style={{ fontSize: 11, color: '#9ca3af', flexShrink: 0 }}>{deal.createdAt}</div>

                  {/* Actions */}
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
      <div style={{ maxWidth: 820, margin: '0 auto', padding: '2rem 1rem' }}>

        {/* Page title */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f2548', margin: 0 }}>{cim.company || 'New Deal'}</h1>
            <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>Follow the steps below to generate and distribute your CIM.</p>
          </div>
          <button onClick={saveDeal} style={{ background: '#fff', color: '#0f2548', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
            💾 Save & Exit
          </button>
        </div>

        {/* Pipeline steps */}
        <div style={{ display: 'flex', gap: 4, marginBottom: '1.75rem', alignItems: 'flex-end' }}>
          {steps.map((s, i) => {
            const active = i === step;
            const done = i < step;
            return (
              <div key={i} onClick={() => setStep(i)} style={{
                flex: 1, textAlign: 'center',
                padding: active ? '18px 6px 14px' : '10px 6px 10px',
                cursor: 'pointer', fontSize: active ? 13 : 11, fontWeight: active ? 700 : 400,
                background: active ? '#0f2548' : done ? '#f0f7ee' : '#fff',
                color: active ? '#fff' : done ? '#27500a' : '#6b7280',
                borderRadius: '8px 8px 0 0',
                border: `1px solid ${active ? '#0f2548' : '#e5e7eb'}`,
                borderBottom: active ? 'none' : '1px solid #e5e7eb',
                boxShadow: active ? '0 -3px 10px rgba(15,37,72,0.15)' : 'none',
                transition: 'all 0.2s', userSelect: 'none',
              }}>
                <div style={{ fontSize: active ? 22 : 15, marginBottom: 4, transition: 'font-size 0.2s' }}>
                  {done ? '✓' : ['📄', '📝', '📤', '🤝', '📊'][i]}
                </div>
                {s}
              </div>
            );
          })}
        </div>

        {/* Step 0 - Transcript */}
        {step === 0 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📄</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Upload Transcript</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Paste or upload your call or meeting transcript</div>
              </div>
            </div>
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => {
                e.preventDefault(); setDragOver(false);
                const file = e.dataTransfer.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = ev => setTranscript(ev.target?.result as string ?? '');
                reader.readAsText(file);
              }}
              onClick={() => document.getElementById('transcript-file-input')?.click()}
              style={{ border: `2px dashed ${dragOver ? '#2a5298' : '#d1d5db'}`, borderRadius: 8, padding: '18px', textAlign: 'center', cursor: 'pointer', background: dragOver ? '#eef3fb' : '#fafafa', marginBottom: 10, transition: 'all 0.2s' }}>
              <div style={{ fontSize: 22, marginBottom: 4 }}>📁</div>
              <div style={{ fontSize: 13, color: '#6b7280' }}>Drop a <strong>.txt</strong> file here, or <span style={{ color: '#2a5298', fontWeight: 600 }}>click to browse</span></div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>Plain text files only</div>
              <input id="transcript-file-input" type="file" accept=".txt,text/plain" style={{ display: 'none' }}
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = ev => setTranscript(ev.target?.result as string ?? '');
                  reader.readAsText(file);
                  e.target.value = '';
                }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
              <span style={{ fontSize: 11, color: '#9ca3af' }}>or paste below</span>
              <div style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
            </div>
            <textarea value={transcript} onChange={e => setTranscript(e.target.value)}
              style={{ width: '100%', height: 180, fontSize: 13, padding: '12px', borderRadius: 8, border: '1px solid #e5e7eb', resize: 'vertical', lineHeight: 1.6, color: '#374151', outline: 'none', background: '#fafafa' }}
              placeholder="Paste your meeting or call transcript here..." />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '1rem' }}>
              <div style={{ fontSize: 12, color: '#9ca3af' }}>{transcript.length > 0 ? `${transcript.length} characters` : 'No transcript yet'}</div>
              <button onClick={mockGenerate} disabled={!transcript.trim() || generating}
                style={{ background: transcript.trim() ? '#0f2548' : '#d1d5db', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: transcript.trim() ? 'pointer' : 'not-allowed', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                {generating ? (
                  <><span style={{ width: 14, height: 14, border: '2px solid #ffffff44', borderTop: '2px solid #fff', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite' }}></span>Generating CIM...</>
                ) : 'Generate Teaser CIM →'}
              </button>
            </div>
          </div>
        )}

        {/* Step 1 - Teaser CIM */}
        {step === 1 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📝</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Teaser CIM</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>Review and edit before sending to market</div>
                </div>
              </div>
              <span style={{ fontSize: 11, background: '#e6f1fb', color: '#185fa5', padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>AI Draft</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
              {[['Company name', 'company'], ['Deal type', 'dealType'], ['Revenue (TTM)', 'revenue'], ['EBITDA', 'ebitda']].map(([label, key]) => (
                <div key={key} style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', border: '1px solid #e5e7eb' }}>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
                  <input value={cim[key]} onChange={e => setCim({ ...cim, [key]: e.target.value })}
                    style={{ width: '100%', fontSize: 14, border: 'none', background: 'transparent', fontWeight: 600, outline: 'none', color: '#0f2548' }} />
                </div>
              ))}
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', border: '1px solid #e5e7eb', marginBottom: 10 }}>
              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Executive summary</div>
              <textarea value={cim.summary} onChange={e => setCim({ ...cim, summary: e.target.value })}
                style={{ width: '100%', fontSize: 13, border: 'none', background: 'transparent', resize: 'vertical', height: 90, outline: 'none', lineHeight: 1.6, color: '#374151' }} />
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', border: '1px solid #e5e7eb', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Investment highlights</div>
              <textarea value={cim.highlights} onChange={e => setCim({ ...cim, highlights: e.target.value })}
                style={{ width: '100%', fontSize: 13, border: 'none', background: 'transparent', resize: 'vertical', height: 90, outline: 'none', lineHeight: 1.6, color: '#374151' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(0)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={() => setStep(2)} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Go to Market →</button>
            </div>
          </div>
        )}

        {/* Step 2 - Go to Market */}
        {step === 2 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📤</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Go to Market</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Add buyers to receive the teaser outreach email</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, minHeight: 40 }}>
              {buyers.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af', padding: '8px 0' }}>No buyers added yet.</div>}
              {buyers.map((b, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 8, padding: '10px 12px', border: '1px solid #e5e7eb' }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f2548' }}>{b.name}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>{b.email}</div>
                  </div>
                  <span style={{ fontSize: 11, background: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: 20 }}>Pending</span>
                  <button onClick={() => setBuyers(buyers.filter((_, j) => j !== i))} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 16 }}>✕</button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: '1.25rem' }}>
              <input value={buyerName} onChange={e => setBuyerName(e.target.value)} placeholder="Buyer name"
                style={{ flex: 1, fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa' }} />
              <input value={buyerEmail} onChange={e => setBuyerEmail(e.target.value)} placeholder="Email address" onKeyDown={e => e.key === 'Enter' && addBuyer()}
                style={{ flex: 1.5, fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa' }} />
              <button onClick={addBuyer} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>+ Add</button>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Outreach email preview</div>
              <div style={{ fontSize: 12, color: '#374151', lineHeight: 1.7 }}>
                <strong>Subject:</strong> Confidential — Acquisition Opportunity: {cim.company || 'Target Company'}<br /><br />
                Dear [Buyer Name],<br /><br />
                Ardent Advisory Group is pleased to present a compelling acquisition opportunity. The target is generating <strong>{cim.revenue || '[Revenue]'}</strong> in revenue with <strong>{cim.ebitda || '[EBITDA]'}</strong> EBITDA.<br /><br />
                Please reply to indicate your interest and we will follow up with an NDA.
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(1)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={() => setStep(3)} disabled={buyers.length === 0}
                style={{ background: buyers.length > 0 ? '#0f2548' : '#d1d5db', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
                Send Outreach ({buyers.length}) →
              </button>
            </div>
          </div>
        )}

        {/* Step 3 - NDA Tracking */}
        {step === 3 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🤝</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>NDA & Response Tracking</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Mark each buyer's response to trigger the next action</div>
              </div>
            </div>
            <div style={{ background: '#f0f7ee', border: '1px solid #c6e0b4', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#27500a', lineHeight: 1.6 }}>
              <strong>Agent logic:</strong> NDA signed → full CIM delivered automatically · Declined → thank-you email sent automatically
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: '1.25rem' }}>
              {buyers.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>No buyers in pipeline.</div>}
              {buyers.map((b, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb' }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#0f2548', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{b.name[0].toUpperCase()}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f2548' }}>{b.name}</div>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>{b.email}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={() => setStatus(i, 'cim_sent')} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${b.status === 'cim_sent' ? '#639922' : '#e5e7eb'}`, background: b.status === 'cim_sent' ? '#eaf3de' : '#fff', color: b.status === 'cim_sent' ? '#27500a' : '#374151', fontWeight: b.status === 'cim_sent' ? 600 : 400 }}>✓ NDA Signed</button>
                    <button onClick={() => setStatus(i, 'declined')} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${b.status === 'declined' ? '#a32d2d' : '#e5e7eb'}`, background: b.status === 'declined' ? '#fcebeb' : '#fff', color: b.status === 'declined' ? '#791f1f' : '#374151', fontWeight: b.status === 'declined' ? 600 : 400 }}>✕ Declined</button>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(2)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={() => setStep(4)} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
            </div>
          </div>
        )}

        {/* Step 4 - Summary */}
        {step === 4 && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📊</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Deal Summary</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>{cim.company || 'Deal'} — pipeline overview</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: '1.25rem' }}>
              <div style={{ background: '#f8fafc', borderRadius: 10, padding: '14px', textAlign: 'center', border: '1px solid #e5e7eb' }}>
                <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>Contacted</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#0f2548' }}>{buyers.length}</div>
              </div>
              <div style={{ background: '#f0f7ee', borderRadius: 10, padding: '14px', textAlign: 'center', border: '1px solid #c6e0b4' }}>
                <div style={{ fontSize: 11, color: '#3b6d11', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>CIMs Sent</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#27500a' }}>{buyers.filter(b => b.status === 'cim_sent').length}</div>
              </div>
              <div style={{ background: '#fef2f2', borderRadius: 10, padding: '14px', textAlign: 'center', border: '1px solid #fca5a5' }}>
                <div style={{ fontSize: 11, color: '#a32d2d', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>Passed</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#791f1f' }}>{buyers.filter(b => b.status === 'declined').length}</div>
              </div>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Activity log</div>
              {buyers.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>No activity yet.</div>}
              {buyers.map((b, i) => (
                <div key={i} style={{ fontSize: 12, lineHeight: 2, color: '#374151', borderBottom: i < buyers.length - 1 ? '1px solid #f3f4f6' : 'none', padding: '2px 0' }}>
                  {b.status === 'cim_sent' ? `✅ ${b.name} — NDA signed, full CIM delivered` :
                    b.status === 'declined' ? `❌ ${b.name} — Passed, thank-you email sent` :
                      `📧 ${b.name} — Teaser outreach sent, awaiting response`}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(3)} style={{ background: 'transparent', border: '1px solid #e5e7eb', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: '#374151' }}>← Back</button>
              <button onClick={saveDeal} style={{ background: '#0f2548', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
                Save & Back to Dashboard
              </button>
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