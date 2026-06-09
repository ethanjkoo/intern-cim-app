'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import { overlayStyle, boxStyle, cancelBtnStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function SendErrorModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'send_error') return null;
  return (
    <div style={overlayStyle} onClick={() => setModal(null)}>
      <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, color: '#dc2626', margin: '0 auto 16px' }}>✕</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#991b1b', marginBottom: 8 }}>Failed to send emails</div>
        <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
          Could not connect to Zoho. Check your credentials in settings and try again.
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={() => setModal(null)} style={cancelBtnStyle}>Close</button>
          <button onClick={() => setModal({ type: 'send_confirm', count: ctx.teaserSelected.size })} style={{ background: COLORS.red, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Retry</button>
        </div>
      </div>
    </div>
  );
}
