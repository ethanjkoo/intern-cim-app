'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import { overlayStyle, boxStyle, xBtnStyle, EMAIL_LABELS, EMAIL_ICONS } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function EmailPreviewModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'email_preview') return null;

  const attachmentFiles: string[] = modal.emailType === 'teaser'
    ? [
        ctx.teaserFile?.name || ctx.activeDeal?.teaserFile || '',
        ctx.ndaFile?.name    || ctx.activeDeal?.ndaFile    || '',
      ].filter(Boolean)
    : modal.emailType === 'nda'
    ? [ctx.ndaFile?.name || ctx.activeDeal?.ndaFile || ''].filter(Boolean)
    : modal.emailType === 'cim'
    ? [ctx.cimFile?.name || ctx.activeDeal?.cimFile || ''].filter(Boolean)
    : [];
  const buyer = modal.buyerIndex !== undefined ? ctx.buyers[modal.buyerIndex] : undefined;
  const resolved = ctx.resolveTemplate(modal.emailType, buyer?.name);
  return (
    <div style={overlayStyle} onClick={() => setModal(null)}>
      <div style={boxStyle} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#1e40af', letterSpacing: 0.2 }}>{EMAIL_ICONS[modal.emailType]}</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{EMAIL_LABELS[modal.emailType]} Email</div>
              <div style={{ fontSize: 12, color: COLORS.muted }}>Preview of what buyers will receive</div>
            </div>
          </div>
          <button onClick={() => setModal(null)} style={xBtnStyle}>✕</button>
        </div>
        <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: '1rem', border: `1px solid ${COLORS.border}` }}>
          <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>From:</strong> {ctx.company.name} &lt;deals@ardentadvisory.com&gt;</div>
          {buyer && <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>To:</strong> {buyer.name} &lt;{buyer.email}&gt;</div>}
          <div style={{ fontSize: 12, color: COLORS.text }}><strong>Subject:</strong> {resolved.subject}</div>
        </div>
        <div style={{ background: COLORS.white, borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, fontSize: 13, color: COLORS.text, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1rem' }}>
          {resolved.body}
        </div>
        {attachmentFiles.length > 0 && (
          <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {attachmentFiles.map(f => (
              <div key={f} style={{ fontSize: 12, color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>{f}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={() => setModal(null)} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Close</button>
        </div>
      </div>
    </div>
  );
}
