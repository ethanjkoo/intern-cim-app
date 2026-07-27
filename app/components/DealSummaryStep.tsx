'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import type { Buyer } from '../types';

type Props = {
  buyers: Buyer[];
  dealName: string;
  signedBuyers: { b: Buyer; i: number }[];
  cimSentBuyers: { b: Buyer; i: number }[];
  redlinedBuyers: { b: Buyer; i: number }[];
  declinedBuyers: { b: Buyer; i: number }[];
  noReplyBuyers: { b: Buyer; i: number }[];
  safeboxBuyers: { b: Buyer; i: number }[];
  onBack: () => void;
  onSave: () => void;
  onViewTranscripts: (buyerIndex: number) => void;
};

export default function DealSummaryStep({
  buyers, dealName,
  redlinedBuyers, noReplyBuyers, safeboxBuyers,
  onBack, onSave, onViewTranscripts,
}: Props) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Deal Summary</div>
          <div style={{ fontSize: 12, color: COLORS.muted }}>{dealName} — full pipeline overview</div>
        </div>
      </div>

      {/* Manual-mode deals track NDA state via ndaStatus (checkbox table) and never
          set replyType, so the counts below check both axes — same rule as the
          deal-header stats in page.tsx. Automatic deals only ever set 'signed'/'declined'
          on replyType, so the extra checks are no-ops there. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 10, marginBottom: '1.25rem' }}>
        {[
          { label: 'Total Buyers',   value: buyers.length,                                       bg: '#f8fafc', color: COLORS.navy },
          { label: 'CIM Delivered',  value: buyers.filter(b => b.cimStatus === 'sent').length,   bg: '#ede9fe', color: '#5b21b6' },
          { label: 'NDA Signed',     value: buyers.filter(b => b.replyType === 'signed' || b.ndaStatus === 'nda_signed').length, bg: '#d1fae5', color: '#065f46' },
          { label: 'Redlined',       value: redlinedBuyers.length,                               bg: '#dbeafe', color: '#1e40af' },
          { label: 'Declined',       value: buyers.filter(b => b.replyType === 'declined' || b.ndaStatus === 'declined').length, bg: '#fef2f2', color: '#991b1b' },
          { label: 'Awaiting Reply', value: noReplyBuyers.filter(({ b }) => b.ndaStatus !== 'nda_signed' && b.ndaStatus !== 'declined').length, bg: '#fef3c7', color: '#92400e' },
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
            (b.replyType === 'signed' || b.ndaStatus === 'nda_signed') ? { dotColor: '#16a34a', label: 'NDA Signed', labelColor: '#065f46', labelBg: '#d1fae5' } :
            b.replyType === 'redlined'            ? { dotColor: '#2563eb', label: 'Redlined',          labelColor: '#1e40af', labelBg: '#dbeafe' } :
            (b.replyType === 'declined' || b.ndaStatus === 'declined') ? { dotColor: '#dc2626', label: 'Declined', labelColor: '#991b1b', labelBg: '#fef2f2' } :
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
              <button
                onClick={() => onViewTranscripts(i)}
                title="View / attach transcripts"
                style={{ fontSize: 11, fontWeight: 600, color: (b.transcriptCount || 0) > 0 ? COLORS.accent : COLORS.muted, background: (b.transcriptCount || 0) > 0 ? '#eff6ff' : '#f1f5f9', border: `1px solid ${(b.transcriptCount || 0) > 0 ? '#bfdbfe' : COLORS.border}`, borderRadius: 8, padding: '4px 10px', cursor: 'pointer', flexShrink: 0 }}
              >
                Transcripts{(b.transcriptCount || 0) > 0 ? ` (${b.transcriptCount})` : ''}
              </button>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
        <button onClick={onSave} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Save & Back to Dashboard</button>
      </div>
    </div>
  );
}
