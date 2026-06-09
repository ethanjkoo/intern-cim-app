'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import Spinner from '../Spinner';
import { overlayStyle, boxStyle, xBtnStyle } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function RedlineConfirmModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'redline_confirm') return null;

  const { buyerIndex, decision } = modal;
  const buyer = ctx.buyers[buyerIndex];
  const isSending = ctx.redlineConfirmSending;
  const accentColor = decision === 'accept' ? COLORS.green : COLORS.red;
  const redlineFileInputId = 'redline-file-input';
  const handleSend = async () => {
    ctx.setRedlineConfirmSending(true);
    setModal(null);
    await ctx.onReplyToRedline(buyerIndex, decision);
    ctx.setRedlineConfirmSending(false);
  };
  return (
    <div style={overlayStyle} onClick={() => { if (!isSending) setModal(null); }}>
      <div style={{ ...boxStyle, maxWidth: 580 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: decision === 'accept' ? '#f0fdf4' : '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, color: decision === 'accept' ? '#16a34a' : '#dc2626' }}>{decision === 'accept' ? '✓' : '✕'}</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{decision === 'accept' ? 'Accept' : 'Decline'} Redlines</div>
              {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>Reply to {buyer.name} &lt;{buyer.email}&gt;</div>}
            </div>
          </div>
          <button onClick={() => setModal(null)} style={xBtnStyle}>✕</button>
        </div>

        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Subject</label>
          <input value={ctx.redlineSubject} onChange={e => ctx.setRedlineSubject(e.target.value)}
            style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' }} />
        </div>

        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Body</label>
          <textarea value={ctx.redlineBody} onChange={e => ctx.setRedlineBody(e.target.value)} rows={8}
            style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', resize: 'vertical', lineHeight: 1.7, color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' }} />
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Attachment <span style={{ color: COLORS.muted, fontWeight: 400 }}>(optional — e.g. revised NDA)</span></label>
          <div onClick={() => document.getElementById(redlineFileInputId)?.click()}
            style={{ border: `2px dashed ${ctx.redlineFile ? COLORS.green : '#cbd5e1'}`, borderRadius: 8, padding: '10px 14px', cursor: 'pointer', background: ctx.redlineFile ? '#f0fdf4' : '#fafafa', display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: ctx.redlineFile ? '#166534' : COLORS.muted }}>
            <span>{ctx.redlineFile ? '✓' : '+'}</span>
            <span>{ctx.redlineFile ? ctx.redlineFile.name : 'Click to attach a file (PDF, DOC, etc.)'}</span>
            {ctx.redlineFile && <button onClick={e => { e.stopPropagation(); ctx.setRedlineFile(null); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 14 }}>✕</button>}
            <input id={redlineFileInputId} type="file" style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) ctx.setRedlineFile(f); e.target.value = ''; }} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={() => setModal(null)} disabled={isSending} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: isSending ? 0.5 : 1 }}>Cancel</button>
          <button onClick={handleSend} disabled={isSending} style={{ background: accentColor, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: isSending ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isSending ? 0.8 : 1 }}>
            {isSending && <Spinner light />}
            {isSending ? 'Sending…' : `Send ${decision === 'accept' ? 'Acceptance' : 'Declination'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
