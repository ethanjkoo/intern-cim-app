'use client';
import { useState, useEffect, useMemo } from 'react';

const NAVY       = '#0a1f3d';
const NAVY_LIGHT = '#152d54';
const BORDER     = '#e2e8f0';
const MUTED      = '#64748b';
const BG         = '#f0f2f7';
const ACCENT     = '#2563eb';

type Deal = { id: number; name: string; stage: string };

type LogEntry = {
  id: number;
  dealId: number;
  buyerId: number | null;
  buyerName: string | null;
  action: string;
  details: string;
  createdAt: string;
};

const BUCKET_LABEL: Record<string, string> = {
  signed: 'Signed NDA',
  cimSent: 'CIM Sent',
  redlined: 'Redlined',
  declined: 'Declined',
  safebox: 'Safebox',
  noReply: 'No Reply',
};

function parseDetails(details: string): Record<string, string> {
  if (!details) return {};
  try { return JSON.parse(details); } catch { return {}; }
}

type ActionStyle = { label: string; color: string; bg: string };

function formatAction(action: string, details: string): ActionStyle {
  const d = parseDetails(details);
  const from = BUCKET_LABEL[d.from] || d.from || '';
  const to   = BUCKET_LABEL[d.to]   || d.to   || '';

  switch (action) {
    case 'buyer_moved':
      return { label: `Moved: ${from || '?'} → ${to || '?'}`, color: '#92400e', bg: '#fef3c7' };
    case 'buyer_added':
      return { label: 'Buyer added', color: '#065f46', bg: '#d1fae5' };
    case 'buyer_deleted':
      return { label: 'Buyer removed', color: '#7f1d1d', bg: '#fee2e2' };
    case 'buyer_unpinned':
      return { label: 'Unpinned (auto-placement restored)', color: MUTED, bg: '#f1f5f9' };
    case 'teaser_sent':
      return { label: 'Teaser sent', color: '#1e40af', bg: '#dbeafe' };
    case 'teaser_resent':
      return { label: 'Teaser resent', color: '#1e40af', bg: '#dbeafe' };
    case 'teaser_status_changed':
      return { label: `Teaser: ${d.from || '?'} → ${d.to || '?'}`, color: '#1e40af', bg: '#dbeafe' };
    case 'nda_signed':
      return { label: 'NDA signed', color: '#5b21b6', bg: '#ede9fe' };
    case 'nda_declined':
      return { label: 'NDA declined', color: '#7f1d1d', bg: '#fee2e2' };
    case 'nda_sent':
      return { label: 'NDA sent', color: '#5b21b6', bg: '#ede9fe' };
    case 'nda_status_changed':
      return { label: `NDA: ${d.from || '?'} → ${d.to || '?'}`, color: '#5b21b6', bg: '#ede9fe' };
    case 'cim_sent':
      return { label: 'CIM sent', color: '#065f46', bg: '#d1fae5' };
    case 'cim_status_changed':
      return { label: `CIM: ${d.from || '?'} → ${d.to || '?'}`, color: '#065f46', bg: '#d1fae5' };
    case 'email_sync_classified': {
      const classified = d.classifiedAs || '?';
      return { label: `Auto-classified → ${classified}`, color: '#1e3a8a', bg: '#eff6ff' };
    }
    case 'sync_completed': {
      const n = parseInt(d.updated ?? '0', 10);
      return {
        label: n > 0 ? `Sync: ${n} buyer${n !== 1 ? 's' : ''} updated` : 'Sync: no changes',
        color: n > 0 ? '#1e3a8a' : MUTED,
        bg: n > 0 ? '#eff6ff' : '#f1f5f9',
      };
    }
    case 'deal_stage_changed':
      return { label: `Stage: ${d.from || '?'} → ${d.to || '?'}`, color: '#3730a3', bg: '#e0e7ff' };
    case 'thankyou_sent':
      return { label: 'Thank-you sent', color: '#065f46', bg: '#d1fae5' };
    case 'followup_sent':
      return { label: 'Follow-up sent', color: '#1e40af', bg: '#dbeafe' };
    default:
      return { label: action.replace(/_/g, ' '), color: MUTED, bg: '#f1f5f9' };
  }
}

function formatTimestamp(ts: string): string {
  if (!ts) return '';
  try {
    const d = new Date(ts.includes('T') ? ts : ts.replace(' ', 'T') + 'Z');
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  } catch {
    return ts;
  }
}

function buyerLabel(entry: LogEntry): string {
  if (entry.buyerName) return entry.buyerName;
  if (entry.buyerId === null) return '—';
  const d = parseDetails(entry.details);
  if (d.name) return `${d.name} (deleted)`;
  return `Buyer #${entry.buyerId} (deleted)`;
}

function Badge({ label, color, bg, small }: ActionStyle & { small?: boolean }) {
  return (
    <span style={{
      display: 'inline-block',
      background: bg, color, borderRadius: 6,
      padding: small ? '2px 7px' : '3px 8px',
      fontSize: small ? 11 : 12, fontWeight: 600,
      whiteSpace: 'nowrap', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis',
    }}>
      {label}
    </span>
  );
}

export default function LogPage() {
  const [deals, setDeals]             = useState<Deal[]>([]);
  const [dealId, setDealId]           = useState<number | null>(null);
  const [entries, setEntries]         = useState<LogEntry[]>([]);
  const [loading, setLoading]         = useState(false);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('dealId');

    fetch('/api/deals')
      .then(r => r.json())
      .then((data: { deals?: Deal[] }) => {
        const list: Deal[] = data.deals ?? [];
        setDeals(list);
        if (idParam) {
          const id = parseInt(idParam, 10);
          setDealId(list.some(d => d.id === id) ? id : (list[0]?.id ?? null));
        } else if (list.length > 0) {
          setDealId(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setDealsLoading(false));
  }, []);

  useEffect(() => {
    if (!dealId) { setEntries([]); return; }
    const params = new URLSearchParams(window.location.search);
    params.set('dealId', String(dealId));
    window.history.replaceState(null, '', `?${params}`);

    setLoading(true);
    fetch(`/api/activity?dealId=${dealId}`)
      .then(r => r.json())
      .then((data: LogEntry[]) => setEntries(Array.isArray(data) ? data : []))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [dealId]);

  // Map batchId → classified events that belong to it
  const batchChildren = useMemo(() => {
    const map = new Map<string, LogEntry[]>();
    for (const entry of entries) {
      if (entry.action === 'email_sync_classified') {
        const d = parseDetails(entry.details);
        if (d.batchId) {
          if (!map.has(d.batchId)) map.set(d.batchId, []);
          map.get(d.batchId)!.push(entry);
        }
      }
    }
    return map;
  }, [entries]);

  // Main list: hide classified events that belong to a batch (shown in dropdown instead)
  const visibleEntries = useMemo(() => {
    const groupedIds = new Set<number>();
    for (const entry of entries) {
      if (entry.action === 'email_sync_classified') {
        const d = parseDetails(entry.details);
        if (d.batchId && batchChildren.has(d.batchId)) groupedIds.add(entry.id);
      }
    }
    return entries.filter(e => !groupedIds.has(e.id));
  }, [entries, batchChildren]);

  const selectedDeal = deals.find(d => d.id === dealId);

  const toggleBatch = (batchId: string) => {
    setExpandedBatches(prev => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId); else next.add(batchId);
      return next;
    });
  };

  return (
    <main style={{ minHeight: '100vh', background: BG, fontFamily: "var(--font-plus-jakarta-sans), 'Plus Jakarta Sans', sans-serif" }}>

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
        <a href="/" className="nav-btn" style={{ textDecoration: 'none' }}>← Deals</a>
        <span style={{ color: '#6b8cba', fontSize: 12 }}>/ Activity Log</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 30, height: 30, borderRadius: 6, background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 700 }}>E</div>
          <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1.5rem' }}>

        {/* Header + deal picker */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -1, background: 'linear-gradient(135deg, #0a1f3d 0%, #2563eb 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>
              Activity Log
            </div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>Buyer movements and status changes</div>
          </div>

          {dealsLoading ? (
            <div style={{ fontSize: 13, color: MUTED }}>Loading deals…</div>
          ) : (
            <select
              value={dealId ?? ''}
              onChange={e => setDealId(Number(e.target.value))}
              style={{
                border: `1px solid ${BORDER}`, borderRadius: 8, padding: '8px 12px',
                fontSize: 13, fontWeight: 600, color: NAVY, background: '#fff',
                cursor: 'pointer', minWidth: 220, outline: 'none',
              }}
            >
              {deals.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          )}
        </div>

        {/* Log table */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: MUTED, fontSize: 14 }}>Loading…</div>
        ) : !dealId ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: MUTED, fontSize: 14 }}>Select a deal to view its activity log.</div>
        ) : visibleEntries.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: MUTED, fontSize: 14 }}>
            No activity recorded for <strong>{selectedDeal?.name ?? 'this deal'}</strong> yet.
            <div style={{ marginTop: 8, fontSize: 12 }}>Events will appear here as buyers are moved, added, or updated.</div>
          </div>
        ) : (
          <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${BORDER}`, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            {/* Table header */}
            <div style={{
              display: 'grid', gridTemplateColumns: '160px 1fr 220px',
              padding: '10px 16px', background: '#f8fafc',
              borderBottom: `1px solid ${BORDER}`,
              fontSize: 11, fontWeight: 700, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.5,
            }}>
              <div>Time</div>
              <div>Buyer</div>
              <div>Event</div>
            </div>

            {visibleEntries.map((entry, i) => {
              const style = formatAction(entry.action, entry.details);
              const isLast = i === visibleEntries.length - 1;
              const isSyncEntry = entry.action === 'sync_completed';
              const batchId = isSyncEntry ? parseDetails(entry.details).batchId : null;
              const children = batchId ? (batchChildren.get(batchId) ?? []) : [];
              const isExpanded = batchId ? expandedBatches.has(batchId) : false;

              return (
                <div key={entry.id}>
                  {/* Main row */}
                  <div
                    style={{
                      display: 'grid', gridTemplateColumns: '160px 1fr 220px',
                      padding: '11px 16px',
                      borderBottom: (!isExpanded && isLast) ? 'none' : `1px solid ${BORDER}`,
                      alignItems: 'center', fontSize: 13,
                      background: isExpanded ? '#fafbff' : undefined,
                    }}
                  >
                    <div style={{ color: MUTED, fontSize: 12 }}>{formatTimestamp(entry.createdAt)}</div>
                    <div style={{ fontWeight: 500, color: NAVY, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {buyerLabel(entry)}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Badge {...style} />
                      {isSyncEntry && children.length > 0 && (
                        <button
                          onClick={() => batchId && toggleBatch(batchId)}
                          title={isExpanded ? 'Collapse' : `Show ${children.length} change${children.length !== 1 ? 's' : ''}`}
                          style={{
                            background: 'none', border: 'none', cursor: 'pointer',
                            color: MUTED, fontSize: 13, padding: '2px 4px', lineHeight: 1,
                            transition: 'transform 0.15s',
                            transform: isExpanded ? 'rotate(180deg)' : 'none',
                          }}
                        >
                          ▼
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded children */}
                  {isExpanded && children.map((child, ci) => {
                    const childStyle = formatAction(child.action, child.details);
                    const isLastChild = ci === children.length - 1;
                    return (
                      <div
                        key={child.id}
                        style={{
                          display: 'grid', gridTemplateColumns: '160px 1fr 220px',
                          padding: '8px 16px 8px 36px',
                          borderBottom: (isLast && isLastChild) ? 'none' : `1px solid ${BORDER}`,
                          alignItems: 'center', fontSize: 12,
                          background: '#f5f7ff',
                        }}
                      >
                        <div style={{ color: MUTED, fontSize: 11 }}>{formatTimestamp(child.createdAt)}</div>
                        <div style={{ fontWeight: 500, color: NAVY, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {buyerLabel(child)}
                        </div>
                        <div>
                          <Badge {...childStyle} small />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {visibleEntries.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 12, color: MUTED, textAlign: 'right' }}>
            {entries.length} event{entries.length !== 1 ? 's' : ''} — newest first
          </div>
        )}
      </div>
    </main>
  );
}
