'use client';
import { useState, useEffect, useCallback } from 'react';

const NAVY       = '#0a1f3d';
const NAVY_LIGHT = '#152d54';
const BORDER     = '#e2e8f0';
const MUTED      = '#64748b';
const BG         = '#f0f2f7';
const ACCENT     = '#2563eb';
const GREEN      = '#16a34a';
const AMBER      = '#d97706';
const ORANGE     = '#ea580c';


type WeekStats = {
  ndaSigned: number;
  declined: number;
  redlined: number;
  noResponse: number;
  emailsSent: number;
  cimSent: number;
};

type DealRow = WeekStats & { id: number; name: string };

type WeekData = {
  weekStart: string;
  weekEnd: string;
  weekStartLabel: string;
  weekEndLabel: string;
  stats: WeekStats;
  deals: DealRow[];
  hasNext: boolean;
};

function currentMonday(): string {
  const d = new Date();
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export default function ReviewPage() {
  const [weekStart, setWeekStart] = useState<string>(currentMonday);
  const [data, setData]           = useState<WeekData | null>(null);
  const [loading, setLoading]     = useState(true);

  const load = useCallback(async (ws: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/weekly-review?weekStart=${ws}`);
      setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(weekStart); }, [weekStart, load]);

  const prev = () => setWeekStart(ws => addDays(ws, -7));
  const next = () => setWeekStart(ws => addDays(ws, 7));

  const CARDS: { key: keyof WeekStats; label: string; icon: string; color: string; bg: string }[] = [
    { key: 'ndaSigned',   label: 'NDAs Signed',    icon: '✅', color: GREEN,  bg: '#f0fdf4' },
    { key: 'declined',    label: 'Passed',          icon: '🚫', color: MUTED,  bg: '#f8fafc' },
    { key: 'noResponse',  label: 'No Response',     icon: '⏳', color: AMBER,  bg: '#fffbeb' },
    { key: 'emailsSent',  label: 'Emails Sent',     icon: '📧', color: ACCENT, bg: '#eff6ff' },
    { key: 'cimSent',     label: 'CIM Sent',        icon: '📁', color: NAVY,   bg: '#f0f4ff' },
  ];

  return (
    <main style={{ minHeight: '100vh', background: BG, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>

      {/* Navbar */}
      <div style={{
        background: `linear-gradient(135deg, ${NAVY} 0%, ${NAVY_LIGHT} 100%)`,
        padding: '0 1.75rem', display: 'flex', alignItems: 'center',
        height: 58, gap: 12, position: 'sticky', top: 0, zIndex: 99,
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        boxShadow: '0 2px 20px rgba(10,31,61,0.3)',
      }}>
        <img src="/logo.png" alt="AAG" style={{ width: 30, height: 30, borderRadius: 6, objectFit: 'contain' }} />
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 14, lineHeight: 1.2 }}>Ardent Advisory</div>
          <div style={{ color: '#6b8cba', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>CIM Pipeline</div>
        </div>
        <div style={{ width: 1, height: 28, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
        <a href="/" style={{ color: '#a0b4cc', fontSize: 12, textDecoration: 'none' }}>← Deals</a>
        <span style={{ color: '#6b8cba', fontSize: 12 }}>/ Weekly Review</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 30, height: 30, borderRadius: 6, background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 700 }}>E</div>
          <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' }}>

        {/* Week navigation */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, marginBottom: '2rem' }}>
          <button
            onClick={prev}
            style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '8px 16px', fontSize: 16, cursor: 'pointer', color: NAVY, fontWeight: 600 }}>
            ←
          </button>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: NAVY }}>
              {data ? `${data.weekStartLabel} – ${data.weekEndLabel}` : weekStart}
            </div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>Weekly Review</div>
          </div>
          <button
            onClick={next}
            disabled={!data?.hasNext}
            style={{ background: data?.hasNext ? '#fff' : '#f1f5f9', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '8px 16px', fontSize: 16, cursor: data?.hasNext ? 'pointer' : 'not-allowed', color: data?.hasNext ? NAVY : '#cbd5e1', fontWeight: 600 }}>
            →
          </button>
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: '4rem', fontSize: 14, color: MUTED }}>Loading…</div>
        )}

        {!loading && data && (
          <>
            {/* Stat cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16, marginBottom: '2rem' }}>
              {CARDS.map(card => (
                <div key={card.key} style={{ background: card.bg, border: `1px solid ${BORDER}`, borderRadius: 14, padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontSize: 22 }}>{card.icon}</div>
                  <div style={{ fontSize: 36, fontWeight: 800, color: card.color, lineHeight: 1 }}>
                    {data.stats[card.key]}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: MUTED, textAlign: 'center' }}>{card.label}</div>
                </div>
              ))}
            </div>

            {/* Per-deal breakdown */}
            <div style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ padding: '1rem 1.25rem', borderBottom: `1px solid ${BORDER}` }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: NAVY }}>Deal Breakdown</div>
              </div>
              {data.deals.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', fontSize: 13, color: MUTED }}>No activity this week</div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc' }}>
                      <th style={{ padding: '10px 1.25rem', textAlign: 'left', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}` }}>Deal</th>
                      {CARDS.map(c => (
                        <th key={c.key} style={{ padding: '10px 1rem', textAlign: 'center', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
                          {c.icon} {c.label}
                        </th>
                      ))}
                      <th style={{ padding: '10px 1rem', textAlign: 'center', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
                        ✏️ Redlined
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.deals.map((deal, i) => (
                      <tr key={deal.id} style={{ borderBottom: i < data.deals.length - 1 ? `1px solid ${BORDER}` : 'none' }}>
                        <td style={{ padding: '12px 1.25rem', fontWeight: 600, color: NAVY }}>{deal.name}</td>
                        {CARDS.map(c => (
                          <td key={c.key} style={{ padding: '12px 1rem', textAlign: 'center', color: deal[c.key] > 0 ? c.color : '#cbd5e1', fontWeight: deal[c.key] > 0 ? 700 : 400 }}>
                            {deal[c.key]}
                          </td>
                        ))}
                        <td style={{ padding: '12px 1rem', textAlign: 'center', color: deal.redlined > 0 ? ORANGE : '#cbd5e1', fontWeight: deal.redlined > 0 ? 700 : 400 }}>
                          {deal.redlined}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
