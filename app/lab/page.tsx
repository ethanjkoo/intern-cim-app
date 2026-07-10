'use client';
import React, { useState } from 'react';
import { COLORS } from '../lib/colors';
import { MIN_SCORE } from '../lib/emailClassifier';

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
  background: '#fff', color: COLORS.text, outline: 'none',
};

// ── Page ──────────────────────────────────────────────────────────────────────

export default function LabPage() {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [hasAttachment, setHasAttachment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ClassifyResponse | null>(null);
  const [error, setError] = useState('');
  const [showCleanedText, setShowCleanedText] = useState(false);

  const classify = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, body, hasAttachment }),
      });
      const data = await res.json().catch(() => null);
      // An error payload ({error}) has no scores — rendering it would crash on result.scores.
      if (!res.ok || !data?.scores) {
        setResult(null);
        setError(data?.error || 'Classification failed — check that you are still signed in.');
        return;
      }
      setResult(data);
    } catch {
      setResult(null);
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const maxScore = result ? Math.max(result.scores.nda_signed, result.scores.redlined, result.scores.declined, 1) : 1;

  return (
    <div style={{ padding: '28px 32px', background: COLORS.bg, minHeight: '100vh', color: COLORS.text }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, color: COLORS.navy, margin: '0 0 4px' }}>Lab</h1>
        <p style={{ fontSize: 13, color: COLORS.muted, margin: 0 }}>Paste any email to see exactly how the classifier scores it.</p>
      </div>

      <div style={{ maxWidth: 720 }}>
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

        {error && (
          <div style={{ marginTop: 16, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#991b1b' }}>
            {error}
          </div>
        )}

        {/* Results */}
        {result && (
          <div style={{ marginTop: 24 }}>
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

            <div style={{ marginBottom: 20, padding: '14px 16px', background: '#fff', borderRadius: 10, border: `1px solid ${COLORS.border}` }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 }}>Scores</div>
              <ScoreBar label="NDA Signed" score={result.scores.nda_signed} max={maxScore} color="#059669" />
              <ScoreBar label="Redlined"   score={result.scores.redlined}   max={maxScore} color="#2563eb" />
              <ScoreBar label="Declined"   score={result.scores.declined}   max={maxScore} color="#dc2626" />
              <div style={{ marginTop: 8, fontSize: 11, color: COLORS.muted }}>MIN_SCORE threshold: {MIN_SCORE} pts</div>
            </div>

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
    </div>
  );
}
