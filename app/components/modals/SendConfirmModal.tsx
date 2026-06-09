'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import Spinner from '../Spinner';
import { overlayStyle, boxStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function SendConfirmModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'send_confirm') return null;
  return (
    <div style={overlayStyle} onClick={() => setModal(null)}>
      <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#1e40af', margin: '0 auto 16px' }}>Send</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Send teaser to {modal.count} buyers?</div>
        <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
          This will send the teaser email with both attachments (Teaser CIM + NDA) to all {modal.count} buyers via Zoho. This cannot be undone.
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={() => setModal(null)} disabled={ctx.sendingTeaser} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: ctx.sendingTeaser ? 'not-allowed' : 'pointer', color: COLORS.text, fontWeight: 500, opacity: ctx.sendingTeaser ? 0.5 : 1 }}>Cancel</button>
          <button onClick={ctx.onSendTeaser} disabled={ctx.sendingTeaser} style={{ background: COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: ctx.sendingTeaser ? 'not-allowed' : 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, opacity: ctx.sendingTeaser ? 0.85 : 1 }}>
            {ctx.sendingTeaser && <Spinner light />}
            {ctx.sendingTeaser ? 'Sending…' : 'Yes, Send Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
