'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import { overlayStyle, boxStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function SendSuccessModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'send_success') return null;
  return (
    <div style={overlayStyle}>
      <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, color: '#16a34a', margin: '0 auto 16px' }}>✓</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Teasers sent!</div>
        <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
          {modal.count} teaser email{modal.count > 1 ? 's were' : ' was'} sent via Zoho. Track responses in the next step.
        </div>
        <button onClick={() => { setModal(null); ctx.onGoToNdaTracking(); }} style={{ background: COLORS.green, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 24px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
          Go to NDA Tracking →
        </button>
      </div>
    </div>
  );
}
