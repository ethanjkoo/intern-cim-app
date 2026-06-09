'use client';
import React from 'react';
import { COLORS } from '../../lib/colors';
import Spinner from '../Spinner';
import { overlayStyle, boxStyle, xBtnStyle, EMAIL_LABELS } from './modalShared';
import type { ModalCtx } from '../ModalOverlay';

export default function ComposeModal({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (modal?.type !== 'compose') return null;

  const { emailType, buyerIndex, editOnly } = modal;
  const buyer = ctx.buyers[buyerIndex];
  type StdFile = { name: string; loaded: boolean };
  const stdFiles: StdFile[] = emailType === 'teaser'
    ? [
        { name: ctx.teaserFile?.name || ctx.activeDeal?.teaserFile || '', loaded: !!ctx.teaserFile },
        { name: ctx.ndaFile?.name    || ctx.activeDeal?.ndaFile    || '', loaded: !!ctx.ndaFile },
      ].filter(f => f.name)
    : emailType === 'nda'
    ? [{ name: ctx.ndaFile?.name || ctx.activeDeal?.ndaFile || '', loaded: !!ctx.ndaFile }].filter(f => f.name)
    : emailType === 'cim'
    ? [{ name: ctx.cimFile?.name || ctx.activeDeal?.cimFile || '', loaded: !!ctx.cimFile }].filter(f => f.name)
    : [];
  const stdFileMissing = stdFiles.some(f => !f.loaded);
  const composeInputId = 'compose-extra-file';
  return (
    <div style={overlayStyle} onClick={() => { if (!ctx.composeSending) setModal(null); }}>
      <div style={{ ...boxStyle, maxWidth: 600 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{editOnly ? 'Edit Draft' : 'Compose'} — {EMAIL_LABELS[emailType]}</div>
            {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>{editOnly ? 'for' : 'To:'} {buyer.name}{!editOnly && ` <${buyer.email}>`}</div>}
          </div>
          <button onClick={() => setModal(null)} disabled={ctx.composeSending} style={xBtnStyle}>✕</button>
        </div>

        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Subject</label>
          <input value={ctx.composeSubject} onChange={e => ctx.setComposeSubject(e.target.value)}
            style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' }} />
        </div>

        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Body</label>
          <textarea value={ctx.composeBody} onChange={e => ctx.setComposeBody(e.target.value)} rows={10}
            style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', resize: 'vertical', lineHeight: 1.7, color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' }} />
        </div>

        {stdFiles.length > 0 && (
          <div style={{ background: stdFileMissing ? '#fef3c7' : '#f0fdf4', border: `1px solid ${stdFileMissing ? '#fcd34d' : '#bbf7d0'}`, borderRadius: 8, padding: '8px 12px', marginBottom: '0.75rem', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {stdFiles.map(f => (
              <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: 6, color: f.loaded ? '#166534' : '#92400e' }}>
                {f.loaded
                  ? <><strong>Attached:</strong> {f.name}</>
                  : <><strong>Not loaded:</strong> {f.name} — re-attach in Upload Docs</>}
              </div>
            ))}
          </div>
        )}

        {!editOnly && (
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, display: 'block', marginBottom: 4 }}>Additional attachment <span style={{ color: COLORS.muted, fontWeight: 400 }}>(optional)</span></label>
            <div onClick={() => document.getElementById(composeInputId)?.click()}
              style={{ border: `2px dashed ${ctx.composeExtraFile ? COLORS.green : '#cbd5e1'}`, borderRadius: 8, padding: '10px 14px', cursor: 'pointer', background: ctx.composeExtraFile ? '#f0fdf4' : '#fafafa', display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: ctx.composeExtraFile ? '#166534' : COLORS.muted }}>
              <span>{ctx.composeExtraFile ? '✓' : '+'}</span>
              <span>{ctx.composeExtraFile ? ctx.composeExtraFile.name : 'Click to attach a file (PDF, DOC, etc.)'}</span>
              {ctx.composeExtraFile && <button onClick={e => { e.stopPropagation(); ctx.setComposeExtraFile(null); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 14 }}>✕</button>}
              <input id={composeInputId} type="file" style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; if (f) ctx.setComposeExtraFile(f); e.target.value = ''; }} />
            </div>
          </div>
        )}

        {!editOnly && !buyer?.zohoRecordId && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: '0.75rem', fontSize: 12, color: '#991b1b' }}>
            This buyer is not linked to a CRM record — email cannot be sent via Zoho.
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={() => setModal(null)} disabled={ctx.composeSending}
            style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: ctx.composeSending ? 0.5 : 1 }}>Cancel</button>
          {editOnly ? (
            <button onClick={() => { ctx.onSaveDraft(ctx.composeSubject, ctx.composeBody, buyerIndex); setModal(null); }}
              style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              Save Changes
            </button>
          ) : (
            <button onClick={ctx.onSendCompose} disabled={ctx.composeSending || !buyer?.zohoRecordId || stdFileMissing}
              style={{ background: (buyer?.zohoRecordId && !stdFileMissing) ? COLORS.accent : '#94a3b8', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: (buyer?.zohoRecordId && !ctx.composeSending && !stdFileMissing) ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', gap: 8 }}>
              {ctx.composeSending && <Spinner light />}
              {ctx.composeSending ? 'Sending…' : `Send to ${buyer?.name ?? 'buyer'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
