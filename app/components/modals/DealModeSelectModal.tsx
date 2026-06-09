'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import { overlayStyle, boxStyle, xBtnStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function DealModeSelectModal({ ctx }: { ctx: ModalCtx }) {
  const { setModal } = ctx;
  return (
    <div style={overlayStyle} onClick={() => setModal(null)}>
      <div style={{ ...boxStyle, maxWidth: 620 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.navy }}>New Deal</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>How would you like to manage this deal&apos;s buyers?</div>
          </div>
          <button onClick={() => setModal(null)} style={xBtnStyle}>✕</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
          {[
            {
              mode: 'automatic' as const,
              icon: 'AUTO',
              iconBg: '#eff6ff', iconColor: '#1e40af',
              title: 'Automatic',
              desc: 'Full pipeline — app sends via Zoho and auto-tracks replies',
              hoverBorder: COLORS.navy, hoverBg: '#f8fafc',
            },
            {
              mode: 'hybrid' as const,
              icon: 'SYNC',
              iconBg: '#f5f3ff', iconColor: '#7c3aed',
              title: 'Hybrid',
              desc: 'You send via Zoho, app auto-tracks inbound replies',
              hoverBorder: '#7c3aed', hoverBg: '#faf5ff',
            },
            {
              mode: 'manual' as const,
              icon: 'LIST',
              iconBg: '#f0fdf4', iconColor: '#065f46',
              title: 'Manual',
              desc: 'Import a buyer list from Zoho or Excel, track statuses manually',
              hoverBorder: '#059669', hoverBg: '#f0fdf4',
            },
          ].map(opt => (
            <button
              key={opt.mode}
              onClick={() => ctx.onSelectMode(opt.mode)}
              style={{ background: COLORS.white, border: `2px solid ${COLORS.border}`, borderRadius: 12, padding: '1rem', cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s' }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = opt.hoverBorder; (e.currentTarget as HTMLButtonElement).style.background = opt.hoverBg; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = COLORS.border; (e.currentTarget as HTMLButtonElement).style.background = COLORS.white; }}
            >
              <div style={{ width: 40, height: 40, borderRadius: 10, background: opt.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: opt.iconColor, marginBottom: 10, letterSpacing: 0.5 }}>{opt.icon}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.navy, marginBottom: 6 }}>{opt.title}</div>
              <div style={{ fontSize: 12, color: COLORS.muted, lineHeight: 1.5 }}>{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
