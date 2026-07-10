'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { COLORS } from '../lib/colors';

const NAVY   = COLORS.navy;
const BORDER = COLORS.border;
const MUTED  = COLORS.muted;
const BG     = COLORS.bg;
const ACCENT = COLORS.accent;
const GREEN  = '#16a34a';
const AMBER  = '#d97706';
const ORANGE = '#ea580c';

type Stats = {
  ndaSigned: number;
  declined: number;
  redlined: number;
  noResponse: number;
  emailsSent: number;
  cimSent: number;
  outreach?: number;
};

type DealRow = Stats & { id: number; name: string; outreach?: number };

type WeekData = {
  weekStart: string;
  weekEnd: string;
  weekStartLabel: string;
  weekEndLabel: string;
  stats: Stats;
  deals: DealRow[];
  hasNext: boolean;
};

type TotalData = {
  stats: Stats;
  deals: DealRow[];
};

function currentMonday(): string {
  const d = new Date();
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const CARDS: { key: keyof Stats; label: string; color: string; bg: string }[] = [
  { key: 'ndaSigned',  label: 'NDAs Signed', color: GREEN,  bg: '#f0fdf4' },
  { key: 'declined',   label: 'Passed',      color: MUTED,  bg: '#f8fafc' },
  { key: 'noResponse', label: 'No Response', color: AMBER,  bg: '#fffbeb' },
  { key: 'emailsSent', label: 'Emails Sent', color: ACCENT, bg: '#eff6ff' },
  { key: 'cimSent',    label: 'CIM Sent',    color: NAVY,   bg: '#f0f4ff' },
];

export default function ReviewPage() {
  const [mode, setMode]         = useState<'weekly' | 'total'>('weekly');
  const [weekStart, setWeekStart] = useState<string>(currentMonday);
  const [weekData, setWeekData]   = useState<WeekData | null>(null);
  const [totalData, setTotalData] = useState<TotalData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');

  const loadWeekly = useCallback(async (ws: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/weekly-review?weekStart=${ws}`);
      if (!res.ok) { setWeekData(null); setError('Could not load review data — you may need to sign in again.'); return; }
      setWeekData(await res.json());
    } catch {
      setWeekData(null);
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTotal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/weekly-review?mode=total');
      if (!res.ok) { setTotalData(null); setError('Could not load review data — you may need to sign in again.'); return; }
      setTotalData(await res.json());
    } catch {
      setTotalData(null);
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'weekly') loadWeekly(weekStart);
    else loadTotal();
  }, [mode, weekStart, loadWeekly, loadTotal]);

  const prev = () => setWeekStart(ws => addDays(ws, -7));
  const next = () => setWeekStart(ws => addDays(ws, 7));

  const data = mode === 'weekly' ? weekData : totalData;
  const stats = data?.stats ?? null;
  const deals = data?.deals ?? [];

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '7px 20px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
    background: active ? NAVY : '#fff',
    color: active ? '#fff' : MUTED,
    boxShadow: active ? '0 1px 4px rgba(10,31,61,0.18)' : 'none',
    transition: 'all 0.15s',
  });

  return (
    <main style={{ minHeight: '100vh', background: BG }}>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' }}>

        {/* Mode toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem' }}>
          <div style={{ fontSize: 30, fontWeight: 700, color: NAVY }}>Review</div>
          <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', borderRadius: 10, padding: 4, border: `1px solid ${BORDER}` }}>
            <button style={tabStyle(mode === 'weekly')} onClick={() => setMode('weekly')}>Weekly</button>
            <button style={tabStyle(mode === 'total')} onClick={() => setMode('total')}>Total</button>
          </div>
        </div>

        {/* Week navigation (weekly mode only) */}
        {mode === 'weekly' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, marginBottom: '2rem' }}>
            <button onClick={prev} style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '8px 16px', fontSize: 16, cursor: 'pointer', color: NAVY, fontWeight: 600 }}>←</button>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: NAVY }}>
                {weekData ? `${weekData.weekStartLabel} – ${weekData.weekEndLabel}` : weekStart}
              </div>
              <div style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>Weekly Review</div>
            </div>
            <button onClick={next} disabled={!weekData?.hasNext}
              style={{ background: weekData?.hasNext ? '#fff' : '#f1f5f9', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '8px 16px', fontSize: 16, cursor: weekData?.hasNext ? 'pointer' : 'not-allowed', color: weekData?.hasNext ? NAVY : '#cbd5e1', fontWeight: 600 }}>→</button>
          </div>
        )}

        {loading && (
          <div style={{ textAlign: 'center', padding: '4rem', fontSize: 14, color: MUTED }}>Loading…</div>
        )}

        {!loading && error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '1.5rem', textAlign: 'center', fontSize: 13, color: '#991b1b' }}>
            {error}
          </div>
        )}

        {!loading && stats && (
          <>
            {/* Stat cards */}
            <div style={{ display: 'grid', gridTemplateColumns: mode === 'total' ? 'repeat(6, 1fr)' : 'repeat(5, 1fr)', gap: 16, marginBottom: '2rem' }}>
              {mode === 'total' && (
                <div style={{ background: '#f0f9ff', border: `1px solid ${BORDER}`, borderRadius: 14, padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontSize: 36, fontWeight: 800, color: '#0369a1', lineHeight: 1 }}>{stats.outreach ?? 0}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: MUTED, textAlign: 'center' }}>Outreach</div>
                </div>
              )}
              {CARDS.map(card => (
                <div key={card.key} style={{ background: card.bg, border: `1px solid ${BORDER}`, borderRadius: 14, padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontSize: 36, fontWeight: 800, color: card.color, lineHeight: 1 }}>{stats[card.key]}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: MUTED, textAlign: 'center' }}>{card.label}</div>
                </div>
              ))}
            </div>

            {/* Per-deal breakdown */}
            <div style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ padding: '1rem 1.25rem', borderBottom: `1px solid ${BORDER}` }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: NAVY }}>Deal Breakdown</div>
              </div>
              {deals.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', fontSize: 13, color: MUTED }}>
                  {mode === 'weekly' ? 'No activity this week' : 'No deals found'}
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc' }}>
                      <th style={{ padding: '10px 1.25rem', textAlign: 'left', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}` }}>Deal</th>
                      {mode === 'total' && (
                        <th style={{ padding: '10px 1rem', textAlign: 'center', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
                          Outreach
                        </th>
                      )}
                      {CARDS.map(c => (
                        <th key={c.key} style={{ padding: '10px 1rem', textAlign: 'center', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
                          {c.label}
                        </th>
                      ))}
                      <th style={{ padding: '10px 1rem', textAlign: 'center', fontWeight: 600, color: MUTED, borderBottom: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
                        Redlined
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {deals.map((deal, i) => (
                      <tr key={deal.id} style={{ borderBottom: i < deals.length - 1 ? `1px solid ${BORDER}` : 'none' }}>
                        <td style={{ padding: '12px 1.25rem', fontWeight: 600, color: NAVY }}>{deal.name}</td>
                        {mode === 'total' && (
                          <td style={{ padding: '12px 1rem', textAlign: 'center', color: (deal.outreach ?? 0) > 0 ? '#0369a1' : '#cbd5e1', fontWeight: (deal.outreach ?? 0) > 0 ? 700 : 400 }}>
                            {deal.outreach ?? 0}
                          </td>
                        )}
                        {CARDS.map(c => (
                          <td key={c.key} style={{ padding: '12px 1rem', textAlign: 'center', color: (deal[c.key] ?? 0) > 0 ? c.color : '#cbd5e1', fontWeight: (deal[c.key] ?? 0) > 0 ? 700 : 400 }}>
                            {deal[c.key] ?? 0}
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
