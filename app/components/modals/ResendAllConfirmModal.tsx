'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import Spinner from '../Spinner';
import { overlayStyle, boxStyle, xBtnStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function ResendAllConfirmModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'resend_all_confirm') return null;

  const noReplyBuyerList = ctx.buyers.filter(b => !b.replyType && b.teaserStatus === 'sent');
  const { body } = ctx.resolveTemplate('teaser');
  const { subject } = ctx.resolveTemplate('teaser');
  const previewSubject = `Follow-Up: ${subject}`;
  return (
    <div style={overlayStyle} onClick={() => { if (!ctx.resendingAll) setModal(null); }}>
      <div style={{ ...boxStyle, maxWidth: 580 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#1e40af' }}>Resend</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Resend Teaser to {noReplyBuyerList.length} buyer{noReplyBuyerList.length !== 1 ? 's' : ''}</div>
              <div style={{ fontSize: 12, color: COLORS.muted }}>Buyers who haven&apos;t replied yet</div>
            </div>
          </div>
          <button onClick={() => setModal(null)} style={xBtnStyle}>✕</button>
        </div>
        <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: '1rem', border: `1px solid ${COLORS.border}` }}>
          <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>From:</strong> {ctx.company.name}</div>
          <div style={{ fontSize: 12, color: COLORS.text, marginBottom: 4 }}><strong>To:</strong> {noReplyBuyerList.map(b => b.name).join(', ')}</div>
          <div style={{ fontSize: 12, color: COLORS.text }}><strong>Subject:</strong> {previewSubject}</div>
        </div>
        <div style={{ background: COLORS.white, borderRadius: 10, padding: '12px 14px', border: `1px solid ${COLORS.border}`, fontSize: 13, color: COLORS.text, lineHeight: 1.8, whiteSpace: 'pre-wrap', marginBottom: '1rem', maxHeight: 220, overflowY: 'auto' }}>
          {body}
        </div>
        <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 12px', marginBottom: '1.25rem', fontSize: 12, color: '#92400e' }}>
          [Buyer Name] and [Signature] will be substituted individually for each recipient.
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={() => setModal(null)} disabled={ctx.resendingAll} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: ctx.resendingAll ? 0.5 : 1 }}>Cancel</button>
          <button onClick={() => { setModal(null); ctx.onResendTeaserAll(); }} disabled={ctx.resendingAll} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: ctx.resendingAll ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
            {ctx.resendingAll && <Spinner light />}
            {ctx.resendingAll ? 'Sending…' : `Send to ${noReplyBuyerList.length} Buyer${noReplyBuyerList.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
