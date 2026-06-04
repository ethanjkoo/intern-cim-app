'use client';
import React, { useState } from 'react';
import { COLORS } from '../lib/colors';

// ── Types ────────────────────────────────────────────────────────────────────

type EmailStatus = 'nda_signed' | 'redlined' | 'declined' | 'replied' | 'no_response' | 'safebox';

interface ClassifyResponse {
  result: EmailStatus;
  pass: 1 | 2;
  freshResult: EmailStatus;
  scores: { nda_signed: number; redlined: number; declined: number };
  firingRules: {
    nda_signed: Array<{ pattern: string; weight: number }>;
    redlined:   Array<{ pattern: string; weight: number }>;
    declined:   Array<{ pattern: string; weight: number }>;
  };
  cleanedText: string;
}

interface VirtualEmail {
  subject: string;
  body: string;
  fromEmail: string;
  hasAttachment: boolean;
}

interface SimResponse {
  deal: { id: number; name: string };
  classifiedEmails: Array<{
    idx: number;
    subject: string;
    fromEmail: string;
    hasAttachment: boolean;
    autoReply: boolean;
    matchesDeal: boolean;
    rawStatus: string;
    status: string;
    pass: 1 | 2;
    scores: { nda_signed: number; redlined: number; declined: number };
    firingRules: {
      nda_signed: Array<{ pattern: string; weight: number }>;
      redlined:   Array<{ pattern: string; weight: number }>;
      declined:   Array<{ pattern: string; weight: number }>;
    };
  }>;
  buyerResults: Array<{
    id: number;
    name: string;
    email: string;
    pinned: boolean;
    currentState: { nda_status: string; reply_type: string; last_reply_at: string };
    proposedState: { nda_status: string; reply_type: string; last_reply_at: string };
    changes: Array<{
      emailIdx: number;
      subject: string;
      status: string;
      fieldChanges: Record<string, { from: string; to: string }>;
      skippedPinned: boolean;
    }>;
    matchedEmailCount: number;
  }>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_STYLE: Record<string, { label: string; color: string; bg: string }> = {
  nda_signed:  { label: 'NDA Signed',  color: '#065f46', bg: '#d1fae5' },
  redlined:    { label: 'Redlined',    color: '#1e40af', bg: '#dbeafe' },
  declined:    { label: 'Declined',    color: '#991b1b', bg: '#fef2f2' },
  replied:     { label: 'Replied',     color: '#374151', bg: '#f3f4f6' },
  no_response: { label: 'No Response', color: '#374151', bg: '#f3f4f6' },
  safebox:     { label: 'Safebox',     color: '#c2410c', bg: '#fff7ed' },
};

function StatusBadge({ status, large }: { status: string; large?: boolean }) {
  const s = STATUS_STYLE[status] ?? { label: status, color: '#374151', bg: '#f3f4f6' };
  return (
    <span style={{
      display: 'inline-block',
      fontSize: large ? 14 : 11,
      fontWeight: 700,
      color: s.color,
      background: s.bg,
      padding: large ? '5px 14px' : '3px 9px',
      borderRadius: 20,
    }}>{s.label}</span>
  );
}

function ScoreBar({ label, score, max, color }: { label: string; score: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, (score / max) * 100) : 0;
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>
        <span>{label}</span>
        <span style={{ fontWeight: 600, color: score > 0 ? COLORS.text : COLORS.muted }}>{score} pts</span>
      </div>
      <div style={{ height: 6, background: '#f3f4f6', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 3, transition: 'width 0.3s' }} />
      </div>
    </div>
  );
}

const inp: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
  border: `1px solid ${COLORS.border}`, fontSize: 13, fontFamily: 'inherit',
  background: '#fff', outline: 'none',
};

// ── Classifier Tab ────────────────────────────────────────────────────────────

function ClassifierTab() {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [hasAttachment, setHasAttachment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ClassifyResponse | null>(null);
  const [showCleanedText, setShowCleanedText] = useState(false);

  const classify = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, body, hasAttachment }),
      });
      setResult(await res.json());
    } finally {
      setLoading(false);
    }
  };

  const maxScore = result ? Math.max(result.scores.nda_signed, result.scores.redlined, result.scores.declined, 1) : 1;

  return (
    <div style={{ maxWidth: 720 }}>
      <p style={{ fontSize: 13, color: COLORS.muted, marginBottom: 20, marginTop: 0 }}>
        Paste any email subject + body to see exactly how the classifier scores it — which rules fired, what pass determined the result, and what the cleaned text looks like after stripping.
      </p>

      {/* Inputs */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
        <div>
          <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.muted, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>Subject</label>
          <input style={inp} value={subject} onChange={e => setSubject(e.target.value)} placeholder="Re: Confidential — Acquisition Opportunity: Deal Name" />
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.muted, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>Body</label>
          <textarea
            style={{ ...inp, minHeight: 140, resize: 'vertical', lineHeight: 1.5 }}
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Paste the full email body here, including any HTML or quoted reply chain..."
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" id="hasAttachment" checked={hasAttachment} onChange={e => setHasAttachment(e.target.checked)} style={{ width: 14, height: 14, cursor: 'pointer' }} />
          <label htmlFor="hasAttachment" style={{ fontSize: 13, color: COLORS.text, cursor: 'pointer' }}>Has attachment</label>
        </div>
      </div>

      <button
        onClick={classify}
        disabled={loading || (!subject && !body)}
        style={{
          padding: '9px 20px', borderRadius: 8, border: 'none', background: COLORS.accent, color: '#fff',
          fontSize: 13, fontWeight: 600, cursor: loading || (!subject && !body) ? 'not-allowed' : 'pointer',
          opacity: loading || (!subject && !body) ? 0.6 : 1,
        }}
      >
        {loading ? 'Classifying…' : 'Classify'}
      </button>

      {/* Results */}
      {result && (
        <div style={{ marginTop: 24 }}>
          {/* Result header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, padding: '14px 16px', background: '#f9fafb', borderRadius: 10, border: `1px solid ${COLORS.border}` }}>
            <StatusBadge status={result.result} large />
            <div style={{ fontSize: 12, color: COLORS.muted }}>
              {result.pass === 1
                ? 'Pass 1 — fresh reply text'
                : 'Pass 2 — full thread (no fresh signal, fell back to quoted content for NDA)'}
            </div>
            {result.pass === 2 && result.freshResult !== result.result && (
              <div style={{ marginLeft: 'auto', fontSize: 11, color: COLORS.muted }}>
                Fresh text alone: <StatusBadge status={result.freshResult} />
              </div>
            )}
          </div>

          {/* Scores */}
          <div style={{ marginBottom: 20, padding: '14px 16px', background: '#fff', borderRadius: 10, border: `1px solid ${COLORS.border}` }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 }}>Scores</div>
            <ScoreBar label="NDA Signed" score={result.scores.nda_signed} max={maxScore} color="#059669" />
            <ScoreBar label="Redlined"   score={result.scores.redlined}   max={maxScore} color="#2563eb" />
            <ScoreBar label="Declined"   score={result.scores.declined}   max={maxScore} color="#dc2626" />
            <div style={{ marginTop: 8, fontSize: 11, color: COLORS.muted }}>MIN_SCORE threshold: 5 pts</div>
          </div>

          {/* Firing rules */}
          {(['nda_signed', 'redlined', 'declined'] as const).map(cat => {
            const rules = result.firingRules[cat];
            if (rules.length === 0) return null;
            const s = STATUS_STYLE[cat];
            return (
              <div key={cat} style={{ marginBottom: 12, padding: '14px 16px', background: '#fff', borderRadius: 10, border: `1px solid ${COLORS.border}` }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: s.color, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>
                  {s.label} — firing rules
                </div>
                {rules.map((r, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12, marginBottom: 5, gap: 12 }}>
                    <code style={{ fontSize: 11, background: '#f3f4f6', padding: '2px 6px', borderRadius: 4, color: '#374151', wordBreak: 'break-all' }}>{r.pattern}</code>
                    <span style={{ flexShrink: 0, fontWeight: 600, color: s.color }}>+{r.weight}</span>
                  </div>
                ))}
              </div>
            );
          })}

          {/* Cleaned text toggle */}
          <button
            onClick={() => setShowCleanedText(v => !v)}
            style={{ fontSize: 12, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
          >
            {showCleanedText ? 'Hide' : 'Show'} cleaned text (what classifier saw)
          </button>
          {showCleanedText && (
            <pre style={{ marginTop: 8, padding: '12px 14px', background: '#f9fafb', borderRadius: 8, border: `1px solid ${COLORS.border}`, fontSize: 11, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: COLORS.muted }}>
              {result.cleanedText || '(empty)'}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sync Simulator Tab ────────────────────────────────────────────────────────

function SimulatorTab() {
  const [deals, setDeals] = useState<Array<{ id: number; name: string }>>([]);
  const [dealsLoaded, setDealsLoaded] = useState(false);
  const [dealId, setDealId] = useState<number | null>(null);
  const [dealName, setDealName] = useState('');
  const [emails, setEmails] = useState<VirtualEmail[]>([{ subject: '', body: '', fromEmail: '', hasAttachment: false }]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SimResponse | null>(null);
  const [expandedEmails, setExpandedEmails] = useState<Set<number>>(new Set());

  const loadDeals = async () => {
    if (dealsLoaded) return;
    const res = await fetch('/api/deals');
    const data = await res.json();
    setDeals((data.deals ?? []).map((d: Record<string, unknown>) => ({ id: d.id as number, name: d.name as string })));
    setDealsLoaded(true);
  };

  const selectDeal = (id: number, name: string) => {
    setDealId(id);
    setDealName(name);
    setEmails([{ subject: `Re: Confidential — Acquisition Opportunity: ${name}`, body: '', fromEmail: '', hasAttachment: false }]);
    setResult(null);
  };

  const updateEmail = (idx: number, field: keyof VirtualEmail, value: string | boolean) => {
    setEmails(prev => prev.map((e, i) => i === idx ? { ...e, [field]: value } : e));
  };

  const addEmail = () => {
    setEmails(prev => [...prev, { subject: dealName ? `Re: Confidential — Acquisition Opportunity: ${dealName}` : '', body: '', fromEmail: '', hasAttachment: false }]);
  };

  const removeEmail = (idx: number) => setEmails(prev => prev.filter((_, i) => i !== idx));

  const runSim = async () => {
    if (!dealId) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/simulate-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId, emails }),
      });
      const data = await res.json();
      setResult(data);
      setExpandedEmails(new Set());
    } finally {
      setLoading(false);
    }
  };

  const toggleEmail = (idx: number) => {
    setExpandedEmails(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  const hasChanges = (b: SimResponse['buyerResults'][0]) =>
    JSON.stringify(b.currentState) !== JSON.stringify(b.proposedState);

  return (
    <div>
      <p style={{ fontSize: 13, color: COLORS.muted, marginBottom: 20, marginTop: 0 }}>
        Pick a deal, compose virtual inbound emails, and see exactly what the sync would do to each buyer — no Zoho calls, no DB writes.
      </p>

      {/* Deal picker */}
      <div style={{ marginBottom: 20 }}>
        <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.muted, display: 'block', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Deal</label>
        <select
          style={{ ...inp, width: 360 }}
          value={dealId ?? ''}
          onChange={e => {
            const id = parseInt(e.target.value);
            const name = deals.find(d => d.id === id)?.name ?? '';
            selectDeal(id, name);
          }}
          onClick={loadDeals}
        >
          <option value="">Select a deal…</option>
          {deals.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      {/* Email composer */}
      {dealId && (
        <>
          <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.text }}>Virtual Emails</div>
            <button
              onClick={addEmail}
              style={{ fontSize: 12, fontWeight: 600, color: COLORS.accent, background: COLORS.accentBg, border: 'none', borderRadius: 6, padding: '5px 12px', cursor: 'pointer' }}
            >
              + Add Email
            </button>
          </div>

          {emails.map((email, idx) => (
            <div key={idx} style={{ marginBottom: 12, padding: '14px 16px', background: '#fff', borderRadius: 10, border: `1px solid ${COLORS.border}` }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.muted }}>Email {idx + 1}</div>
                {emails.length > 1 && (
                  <button onClick={() => removeEmail(idx)} style={{ fontSize: 11, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: COLORS.muted, display: 'block', marginBottom: 3 }}>From</label>
                  <input style={inp} value={email.fromEmail} onChange={e => updateEmail(idx, 'fromEmail', e.target.value)} placeholder="buyer@company.com" />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: COLORS.muted, display: 'block', marginBottom: 3 }}>Subject</label>
                  <input style={inp} value={email.subject} onChange={e => updateEmail(idx, 'subject', e.target.value)} placeholder="Re: Deal Name" />
                </div>
              </div>
              <div style={{ marginBottom: 10 }}>
                <label style={{ fontSize: 11, color: COLORS.muted, display: 'block', marginBottom: 3 }}>Body</label>
                <textarea
                  style={{ ...inp, minHeight: 80, resize: 'vertical' }}
                  value={email.body}
                  onChange={e => updateEmail(idx, 'body', e.target.value)}
                  placeholder="Please find the signed NDA attached."
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" id={`att-${idx}`} checked={email.hasAttachment} onChange={e => updateEmail(idx, 'hasAttachment', e.target.checked)} style={{ width: 13, height: 13 }} />
                <label htmlFor={`att-${idx}`} style={{ fontSize: 12, color: COLORS.text, cursor: 'pointer' }}>Has attachment</label>
              </div>
            </div>
          ))}

          <button
            onClick={runSim}
            disabled={loading}
            style={{ padding: '9px 20px', borderRadius: 8, border: 'none', background: COLORS.accent, color: '#fff', fontSize: 13, fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.6 : 1 }}
          >
            {loading ? 'Running…' : 'Run Simulation'}
          </button>
        </>
      )}

      {/* Results */}
      {result && (
        <div style={{ marginTop: 28 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.text, marginBottom: 16 }}>Results — {result.deal.name}</div>

          {/* Email classification summary */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>Email Classifications</div>
            {result.classifiedEmails.map(email => (
              <div key={email.idx} style={{ marginBottom: 8, borderRadius: 10, border: `1px solid ${COLORS.border}`, overflow: 'hidden' }}>
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: '#f9fafb', cursor: 'pointer' }}
                  onClick={() => toggleEmail(email.idx)}
                >
                  <StatusBadge status={email.status} />
                  {!email.matchesDeal && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}>NO SUBJECT MATCH</span>}
                  {email.autoReply && <span style={{ fontSize: 11, color: '#c2410c', fontWeight: 600 }}>AUTO-REPLY</span>}
                  {email.hasAttachment && <span style={{ fontSize: 11, color: COLORS.muted }}>📎</span>}
                  <span style={{ fontSize: 12, color: COLORS.muted, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{email.subject || '(no subject)'}</span>
                  <span style={{ fontSize: 11, color: COLORS.muted }}>Pass {email.pass}</span>
                  <span style={{ fontSize: 11, color: COLORS.muted }}>{expandedEmails.has(email.idx) ? '▲' : '▼'}</span>
                </div>
                {expandedEmails.has(email.idx) && (
                  <div style={{ padding: '12px 14px', background: '#fff' }}>
                    <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 8 }}>From: {email.fromEmail || '—'}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
                      {(['nda_signed', 'redlined', 'declined'] as const).map(cat => {
                        const s = STATUS_STYLE[cat];
                        return (
                          <div key={cat} style={{ padding: '8px 10px', borderRadius: 8, background: '#f9fafb', border: `1px solid ${COLORS.border}` }}>
                            <div style={{ fontSize: 10, fontWeight: 700, color: s.color, marginBottom: 4 }}>{s.label}</div>
                            <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.text }}>{email.scores[cat]} pts</div>
                            {email.firingRules[cat].map((r, i) => (
                              <div key={i} style={{ fontSize: 10, color: COLORS.muted, marginTop: 2 }}>+{r.weight}: <code style={{ fontSize: 10 }}>{r.pattern.slice(0, 40)}</code></div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Buyer impact */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>Buyer Impact</div>
            {result.buyerResults.map(buyer => {
              const changed = hasChanges(buyer);
              return (
                <div key={buyer.id} style={{ marginBottom: 10, padding: '14px 16px', background: '#fff', borderRadius: 10, border: `1px solid ${changed ? '#86efac' : COLORS.border}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: changed ? 12 : 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.text }}>{buyer.name}</div>
                    <div style={{ fontSize: 11, color: COLORS.muted }}>{buyer.email}</div>
                    {buyer.pinned && <span style={{ fontSize: 11, fontWeight: 700, color: '#c2410c', background: '#fff7ed', padding: '2px 7px', borderRadius: 10 }}>PINNED</span>}
                    <div style={{ marginLeft: 'auto', fontSize: 11, color: COLORS.muted }}>{buyer.matchedEmailCount} email{buyer.matchedEmailCount !== 1 ? 's' : ''} matched</div>
                  </div>

                  {changed ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      {/* Current */}
                      <div style={{ padding: '10px 12px', background: '#f9fafb', borderRadius: 8, border: `1px solid ${COLORS.border}` }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: COLORS.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Current</div>
                        <StateRow label="nda_status" value={buyer.currentState.nda_status} />
                        <StateRow label="reply_type" value={buyer.currentState.reply_type} />
                        <StateRow label="last_reply_at" value={buyer.currentState.last_reply_at ? 'set' : 'empty'} />
                      </div>
                      {/* Proposed */}
                      <div style={{ padding: '10px 12px', background: '#f0fdf4', borderRadius: 8, border: '1px solid #86efac' }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: '#065f46', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>After Sync</div>
                        <StateRow label="nda_status" value={buyer.proposedState.nda_status} highlight={buyer.currentState.nda_status !== buyer.proposedState.nda_status} />
                        <StateRow label="reply_type" value={buyer.proposedState.reply_type} highlight={buyer.currentState.reply_type !== buyer.proposedState.reply_type} />
                        <StateRow label="last_reply_at" value={buyer.proposedState.last_reply_at ? 'set' : 'empty'} highlight={!buyer.currentState.last_reply_at && !!buyer.proposedState.last_reply_at} />
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: COLORS.muted }}>
                      {buyer.matchedEmailCount === 0 ? 'No emails matched this deal name — no changes.' : 'No field changes — all emails were low-signal or already at a higher status.'}
                    </div>
                  )}

                  {buyer.changes.filter(c => c.skippedPinned).length > 0 && (
                    <div style={{ marginTop: 10, fontSize: 12, color: '#c2410c', background: '#fff7ed', borderRadius: 6, padding: '6px 10px' }}>
                      Pinned — field updates skipped, emails still logged.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function StateRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
      <span style={{ color: '#6B7280' }}>{label}</span>
      <span style={{ fontWeight: highlight ? 700 : 400, color: highlight ? '#065f46' : COLORS.text }}>{value || '—'}</span>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function LabPage() {
  const [tab, setTab] = useState<'classifier' | 'simulator'>('classifier');

  const tabBtn = (t: typeof tab, label: string) => (
    <button
      onClick={() => setTab(t)}
      style={{
        padding: '8px 18px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
        background: tab === t ? COLORS.accent : 'transparent',
        color: tab === t ? '#fff' : COLORS.muted,
        transition: 'background 0.15s, color 0.15s',
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ padding: '28px 32px', fontFamily: "var(--font-plus-jakarta-sans), 'Plus Jakarta Sans', sans-serif" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: COLORS.text, margin: '0 0 4px' }}>Lab</h1>
        <p style={{ fontSize: 13, color: COLORS.muted, margin: 0 }}>Internal tools for testing the email classifier and sync logic.</p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: '#f3f4f6', borderRadius: 10, padding: 4, width: 'fit-content' }}>
        {tabBtn('classifier', 'Classifier')}
        {tabBtn('simulator', 'Sync Simulator')}
      </div>

      {tab === 'classifier' ? <ClassifierTab /> : <SimulatorTab />}
    </div>
  );
}
