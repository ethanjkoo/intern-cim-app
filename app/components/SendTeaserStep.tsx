'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import type { Buyer, Deal, Modal } from '../types';
import type { Templates } from '../lib/defaultSettings';

type Props = {
  buyers: Buyer[];
  teaserSelected: Set<string>;
  setTeaserSelected: React.Dispatch<React.SetStateAction<Set<string>>>;
  draftTemplates: Record<string, { subject: string; body: string }>;
  zohoConnected: boolean;
  quotaToday: number;
  activeDeal: Deal | null;
  teaserFile: File | null;
  ndaFile: File | null;
  resolveTemplate: (type: keyof Templates, bName?: string) => { subject: string; body: string };
  openCompose: (emailType: keyof Templates, buyerIndex: number, editOnly?: boolean) => void;
  setModal: (m: Modal) => void;
  onBack: () => void;
};

export default function SendTeaserStep({
  buyers, teaserSelected, setTeaserSelected, draftTemplates,
  zohoConnected, quotaToday, activeDeal, teaserFile, ndaFile,
  resolveTemplate, openCompose, setModal, onBack,
}: Props) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Send Teaser</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>Select buyers and send ({buyers.length} total)</div>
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
              <div style={{ width: 26, height: 26, borderRadius: 6, background: alreadySent ? '#cbd5e1' : checked ? COLORS.accent : '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{(b.name || '?')[0].toUpperCase()}</div>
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
        <button onClick={onBack} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
        {(() => {
          // Block sends that would blow the daily quota — otherwise the server 429s
          // partway through the batch and the user gets a generic error with no
          // indication of which buyers made it.
          const exceedsQuota = teaserSelected.size + quotaToday > 100;
          const disabled = teaserSelected.size === 0 || exceedsQuota;
          return (
            <button onClick={() => !disabled && setModal({ type: 'send_confirm', count: teaserSelected.size })} disabled={disabled}
              style={{ background: disabled ? '#94a3b8' : COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 600 }}>
              {exceedsQuota
                ? `Over daily limit — deselect ${teaserSelected.size + quotaToday - 100}`
                : `Send Teaser to ${teaserSelected.size} Buyer${teaserSelected.size !== 1 ? 's' : ''} →`}
            </button>
          );
        })()}
      </div>
    </div>
  );
}
