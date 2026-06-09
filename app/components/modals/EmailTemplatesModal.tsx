'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import { overlayStyle, boxStyle, cancelBtnStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function EmailTemplatesModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'email_templates') return null;
  return (
    <div style={overlayStyle} onClick={() => setModal(null)}>
      <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#1e40af', margin: '0 auto 16px' }}>Email</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Edit Email Templates</div>
        <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
          Email templates are managed in Settings. Changes apply to all deals.
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={() => setModal(null)} style={cancelBtnStyle}>Cancel</button>
          <a href="/settings?tab=templates" style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600, textDecoration: 'none' }}>
            Go to Settings →
          </a>
        </div>
      </div>
    </div>
  );
}
