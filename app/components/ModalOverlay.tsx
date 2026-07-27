'use client';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { COLORS } from '../lib/colors';
import Spinner from './Spinner';
import type { Modal, Buyer, Deal } from '../types';
import type { Templates, Company } from '../lib/defaultSettings';
import { fileToText } from '../lib/clientApi';

type ChainEvent = {
  id: number;
  direction: 'in' | 'out';
  classified_status: string;
  subject: string;
  received_at: string;
  has_attachment: number;
  from_email: string;
  body: string;
};

export type ModalCtx = {
  modal: Modal;
  setModal: (m: Modal) => void;
  buyers: Buyer[];
  dealName: string;
  company: Company;
  teaserFile: File | null;
  ndaFile: File | null;
  cimFile: File | null;
  activeDeal: Deal | null;
  teaserSelected: Set<string>;
  sendingTeaser: boolean;
  onSendTeaser: () => void;
  composeSending: boolean;
  composeSubject: string;
  composeBody: string;
  composeExtraFile: File | null;
  setComposeSubject: (s: string) => void;
  setComposeBody: (s: string) => void;
  setComposeExtraFile: (f: File | null) => void;
  onSendCompose: () => void;
  onSaveDraft: (subject: string, body: string, buyerIndex: number) => void;
  resendingAll: boolean;
  onResendTeaserAll: () => void;
  redlineConfirmSending: boolean;
  setRedlineConfirmSending: (v: boolean) => void;
  redlineSubject: string;
  setRedlineSubject: (s: string) => void;
  redlineBody: string;
  setRedlineBody: (s: string) => void;
  redlineFile: File | null;
  setRedlineFile: (f: File | null) => void;
  onReplyToRedline: (buyerIndex: number, decision: 'accept' | 'decline') => Promise<void>;
  onGoToNdaTracking: () => void;
  onSelectMode: (mode: 'automatic' | 'manual' | 'hybrid') => void;
  resolveTemplate: (type: keyof Templates, bName?: string) => { subject: string; body: string };
  onTranscriptCountChange?: (buyerId: number, count: number) => void;
};

export default function ModalOverlay({ ctx }: { ctx: ModalCtx }) {
  const { modal, setModal } = ctx;
  if (!modal) return null;

  const overlayStyle: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(10,31,61,0.6)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
    backdropFilter: 'blur(4px)',
  };
  const boxStyle: React.CSSProperties = {
    background: COLORS.white, borderRadius: 16, padding: '1.75rem',
    width: '100%', maxWidth: 560, maxHeight: '85vh', overflowY: 'auto',
    boxShadow: '0 25px 80px rgba(10,31,61,0.25)',
    border: `1px solid ${COLORS.border}`,
  };

  if (modal.type === 'deal_mode_select') {
    return (
      <div style={overlayStyle} onClick={() => setModal(null)}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 620 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.navy }}>New Deal</div>
              <div style={{ fontSize: 12, color: COLORS.muted }}>How would you like to manage this deal&apos;s buyers?</div>
            </div>
            <button onClick={() => setModal(null)} className="modal-close-btn">✕</button>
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

  if (modal.type === 'email_preview') {
    const labels: Record<string, string> = {
      teaser: 'Teaser Outreach', nda: 'NDA Request', cim: 'CIM Delivery',
      thankyou: 'Thank You', redline_accept: 'Accept Redlines', redline_decline: 'Decline Redlines',
    };
    const icons: Record<string, string> = {
      teaser: 'T', nda: 'NDA', cim: 'CIM', thankyou: 'TY', redline_accept: 'ACC', redline_decline: 'DEC',
    };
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
        <div className="modal-enter" style={boxStyle} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#1e40af', letterSpacing: 0.2 }}>{icons[modal.emailType]}</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{labels[modal.emailType]} Email</div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>Preview of what buyers will receive</div>
              </div>
            </div>
            <button onClick={() => setModal(null)} className="modal-close-btn">✕</button>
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

  if (modal.type === 'send_confirm') {
    return (
      <div style={overlayStyle} onClick={() => setModal(null)}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#1e40af', margin: '0 auto 16px' }}>Send</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Send teaser to {modal.count} buyers?</div>
          <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
            This will send the teaser email with both attachments (Teaser CIM + NDA) to all {modal.count} buyers via Zoho. This cannot be undone.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button onClick={() => setModal(null)} disabled={ctx.sendingTeaser} className="btn-secondary">Cancel</button>
            <button onClick={ctx.onSendTeaser} disabled={ctx.sendingTeaser} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {ctx.sendingTeaser && <Spinner light />}
              {ctx.sendingTeaser ? 'Sending…' : 'Yes, Send Now'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'send_success') {
    return (
      <div style={overlayStyle}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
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

  if (modal.type === 'send_error') {
    return (
      <div style={overlayStyle} onClick={() => setModal(null)}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, color: '#dc2626', margin: '0 auto 16px' }}>✕</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#991b1b', marginBottom: 8 }}>Failed to send emails</div>
          <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
            Could not connect to Zoho. Check your credentials in settings and try again.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button onClick={() => setModal(null)} className="btn-secondary">Close</button>
            <button onClick={() => setModal({ type: 'send_confirm', count: ctx.teaserSelected.size })} className="btn-danger">Retry</button>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'email_templates') {
    return (
      <div style={overlayStyle} onClick={() => setModal(null)}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#1e40af', margin: '0 auto 16px' }}>Email</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Edit Email Templates</div>
          <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
            Email templates are managed in Settings. Changes apply to all deals.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>Cancel</button>
            <Link href="/settings?tab=templates" style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600, textDecoration: 'none' }}>
              Go to Settings →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'compose') {
    const { emailType, buyerIndex, editOnly } = modal;
    const buyer = ctx.buyers[buyerIndex];
    const emailLabels: Record<string, string> = {
      teaser: 'Teaser Outreach', nda: 'NDA Request', cim: 'CIM Delivery',
      thankyou: 'Thank You', followup: 'Follow-Up',
    };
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
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 600 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{editOnly ? 'Edit Draft' : 'Compose'} — {emailLabels[emailType]}</div>
              {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>{editOnly ? `for ${buyer.name}` : `To: ${buyer.name} <${buyer.email}>`}</div>}
            </div>
            <button onClick={() => setModal(null)} disabled={ctx.composeSending} className="modal-close-btn">✕</button>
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

          {!editOnly && stdFiles.length > 0 && (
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
            <button onClick={() => setModal(null)} disabled={ctx.composeSending} className="btn-secondary">Cancel</button>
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

  if (modal.type === 'redline_confirm') {
    const { buyerIndex, decision } = modal;
    const buyer = ctx.buyers[buyerIndex];
    const isSending = ctx.redlineConfirmSending;
    const accentColor = decision === 'accept' ? COLORS.green : COLORS.red;
    const redlineFileInputId = 'redline-file-input';
    const handleSend = async () => {
      ctx.setRedlineConfirmSending(true);
      try {
        await ctx.onReplyToRedline(buyerIndex, decision);
      } finally {
        ctx.setRedlineConfirmSending(false);
      }
    };
    return (
      <div style={overlayStyle} onClick={() => { if (!isSending) setModal(null); }}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 580 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: decision === 'accept' ? '#f0fdf4' : '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, color: decision === 'accept' ? '#16a34a' : '#dc2626' }}>{decision === 'accept' ? '✓' : '✕'}</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{decision === 'accept' ? 'Accept' : 'Decline'} Redlines</div>
                {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>Reply to {buyer.name} &lt;{buyer.email}&gt;</div>}
              </div>
            </div>
            <button onClick={() => setModal(null)} disabled={isSending} className="modal-close-btn">✕</button>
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
            <button onClick={() => setModal(null)} disabled={isSending} className="btn-secondary">Cancel</button>
            <button onClick={handleSend} disabled={isSending} style={{ background: accentColor, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: isSending ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: isSending ? 0.8 : 1 }}>
              {isSending && <Spinner light />}
              {isSending ? 'Sending…' : `Send ${decision === 'accept' ? 'Acceptance' : 'Declination'}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'email_chain') {
    return <EmailChainModal buyer={ctx.buyers[modal.buyerIndex]} onClose={() => setModal(null)} />;
  }

  if (modal.type === 'transcripts') {
    return (
      <TranscriptsModal
        buyer={ctx.buyers[modal.buyerIndex]}
        onClose={() => setModal(null)}
        onCountChange={ctx.onTranscriptCountChange}
      />
    );
  }

  if (modal.type === 'resend_all_confirm') {
    const noReplyBuyerList = ctx.buyers.filter(b => !b.replyType && !b.lastReplyAt && b.teaserStatus === 'sent');
    const { subject, body } = ctx.resolveTemplate('teaser');
    const previewSubject = `Follow-Up: ${subject}`;
    return (
      <div style={overlayStyle} onClick={() => { if (!ctx.resendingAll) setModal(null); }}>
        <div className="modal-enter" style={{ ...boxStyle, maxWidth: 580 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#1e40af' }}>Resend</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Resend Teaser to {noReplyBuyerList.length} buyer{noReplyBuyerList.length !== 1 ? 's' : ''}</div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>Buyers who haven&apos;t replied yet</div>
              </div>
            </div>
            <button onClick={() => setModal(null)} className="modal-close-btn">✕</button>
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
            <button onClick={() => setModal(null)} disabled={ctx.resendingAll} className="btn-secondary">Cancel</button>
            <button onClick={() => { setModal(null); ctx.onResendTeaserAll(); }} disabled={ctx.resendingAll} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {ctx.resendingAll && <Spinner light />}
              {ctx.resendingAll ? 'Sending…' : `Send to ${noReplyBuyerList.length} Buyer${noReplyBuyerList.length !== 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

function htmlToText(html: string): string {
  if (!html) return '';
  if (!html.includes('<')) return html.trim();
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('blockquote, [class*="quote"], [id*="quote"], script, style, head').forEach(el => el.remove());
    return (doc.body?.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  nda_signed: { label: 'NDA Signed',  color: '#065f46', bg: '#d1fae5' },
  redlined:   { label: 'Redlined',    color: '#1e40af', bg: '#dbeafe' },
  declined:   { label: 'Declined',    color: '#991b1b', bg: '#fef2f2' },
  // 'replied' covers any sub-threshold reply (auto-replies AND genuine ones the
  // classifier wasn't confident about) — don't label them all as auto-replies.
  replied:    { label: 'Reply',       color: '#92400e', bg: '#fef3c7' },
};

function EmailChainModal({ buyer, onClose }: { buyer: Buyer; onClose: () => void }) {
  const [events, setEvents] = useState<ChainEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!buyer?.id) return;
    fetch(`/api/emails/chain?buyerId=${buyer.id}`)
      .then(async r => {
        // An API error ({error}) would otherwise render as "no replies yet".
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(d => { setEvents(d.events ?? []); })
      .catch(() => setError('Failed to load email chain'))
      .finally(() => setLoading(false));
  }, [buyer?.id]);

  const overlayStyle: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(10,31,61,0.6)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
    backdropFilter: 'blur(4px)',
  };

  const formatDate = (s: string) => {
    if (!s) return '—';
    const d = new Date(s);
    return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="modal-enter" style={{ background: COLORS.white, borderRadius: 16, padding: '1.75rem', width: '100%', maxWidth: 640, maxHeight: '80vh', overflowY: 'auto', boxShadow: '0 25px 80px rgba(10,31,61,0.25)', border: `1px solid ${COLORS.border}` }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Email Chain</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{buyer?.name} &lt;{buyer?.email}&gt;</div>
          </div>
          <button onClick={onClose} className="modal-close-btn">✕</button>
        </div>

        {loading && <div style={{ textAlign: 'center', padding: '2rem', fontSize: 13, color: COLORS.muted }}>Loading…</div>}
        {error && <div style={{ textAlign: 'center', padding: '2rem', fontSize: 13, color: '#dc2626' }}>{error}</div>}
        {!loading && !error && events.filter(ev => ev.direction === 'in').length === 0 && (
          <div style={{ textAlign: 'center', padding: '2rem', fontSize: 13, color: COLORS.muted }}>No inbound replies recorded yet.</div>
        )}
        {!loading && events.filter(ev => ev.direction === 'in').length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {events.filter(ev => ev.direction === 'in').map(ev => {
              const badge = STATUS_LABELS[ev.classified_status];
              const bodyText = htmlToText(ev.body);
              return (
                <div key={ev.id} style={{ background: '#f8fafc', border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: '10px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    {badge && (
                      <span style={{ fontSize: 10, fontWeight: 700, color: badge.color, background: badge.bg, borderRadius: 4, padding: '2px 7px', letterSpacing: 0.3 }}>
                        {badge.label}
                      </span>
                    )}
                    {ev.has_attachment === 1 && (
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#0e7490', background: '#cffafe', borderRadius: 4, padding: '2px 6px', letterSpacing: 0.3 }}>ATT</span>
                    )}
                    <span style={{ fontSize: 11, color: COLORS.muted, marginLeft: 'auto' }}>{formatDate(ev.received_at)}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy, marginBottom: 2 }}>{ev.subject || '(no subject)'}</div>
                  {ev.from_email && (
                    <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: bodyText ? 6 : 0 }}>From: {ev.from_email}</div>
                  )}
                  {bodyText && (
                    <div style={{ fontSize: 12, color: '#374151', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '8px 10px', marginTop: 6, whiteSpace: 'pre-wrap', maxHeight: 200, overflowY: 'auto', lineHeight: 1.5 }}>
                      {bodyText}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

type TranscriptRow = {
  id: number;
  buyer_id: number;
  deal_id: number;
  title: string;
  content: string;
  source: string;
  created_at: string;
};

const TRANSCRIPT_INPUT_ID = 'transcript-file-input';

function TranscriptsModal({ buyer, onClose, onCountChange }: { buyer: Buyer; onClose: () => void; onCountChange?: (buyerId: number, count: number) => void }) {
  const [transcripts, setTranscripts] = useState<TranscriptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = () => {
    if (!buyer?.id) return;
    fetch(`/api/buyers/${buyer.id}/transcripts`)
      .then(r => r.json())
      .then(d => { setTranscripts(d.transcripts ?? []); setLoaded(true); })
      .catch(() => setError('Failed to load transcripts'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyer?.id]);

  // Sync the parent's transcript-count badge from an effect. It used to be
  // called inside setTranscripts updater functions, but React runs updaters
  // during render — setState on Home from there is illegal. Gated on `loaded`
  // so a failed fetch can't zero the badge.
  useEffect(() => {
    if (loaded && buyer?.id != null && onCountChange) onCountChange(buyer.id, transcripts.length);
    // onCountChange is an inline arrow recreated by the parent every render —
    // depending on it would re-fire this effect in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, transcripts, buyer?.id]);

  const handleFile = async (file: File) => {
    if (!buyer?.id) return;
    setError('');
    setUploading(true);
    try {
      const content = await fileToText(file);
      if (!content.trim()) { setError('That file is empty.'); return; }
      const title = file.name.replace(/\.[^.]+$/, '');
      const res = await fetch(`/api/buyers/${buyer.id}/transcripts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content }),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || 'Failed to save transcript'); return; }
      const { transcript } = await res.json();
      setTranscripts(prev => [transcript as TranscriptRow, ...prev]);
      setOpenId((transcript as TranscriptRow).id);
    } catch {
      setError('Could not read that file.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this transcript? This cannot be undone.')) return;
    const res = await fetch(`/api/transcripts/${id}`, { method: 'DELETE' });
    if (!res.ok) { setError('Failed to delete transcript'); return; }
    setTranscripts(prev => prev.filter(t => t.id !== id));
    if (openId === id) setOpenId(null);
  };

  const overlayStyle: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(10,31,61,0.6)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
    backdropFilter: 'blur(4px)',
  };

  const formatDate = (s: string) => {
    if (!s) return '—';
    const d = new Date(s.includes('Z') || s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
    return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="modal-enter" style={{ background: COLORS.white, borderRadius: 16, padding: '1.75rem', width: '100%', maxWidth: 640, maxHeight: '80vh', overflowY: 'auto', boxShadow: '0 25px 80px rgba(10,31,61,0.25)', border: `1px solid ${COLORS.border}` }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Transcripts</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{buyer?.name} &lt;{buyer?.email}&gt;</div>
          </div>
          <button onClick={onClose} className="modal-close-btn">✕</button>
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <div onClick={() => { if (!uploading) document.getElementById(TRANSCRIPT_INPUT_ID)?.click(); }}
            style={{ border: '2px dashed #cbd5e1', borderRadius: 8, padding: '12px 14px', cursor: uploading ? 'wait' : 'pointer', background: '#fafafa', display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: COLORS.muted }}>
            <span>{uploading ? '…' : '+'}</span>
            <span>{uploading ? 'Reading file…' : 'Attach a transcript (.txt, .vtt, .srt)'}</span>
            <input id={TRANSCRIPT_INPUT_ID} type="file" accept=".txt,.vtt,.srt,text/plain" style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
          </div>
        </div>

        {error && <div style={{ fontSize: 12, color: '#dc2626', marginBottom: '0.75rem' }}>{error}</div>}

        {loading && <div style={{ textAlign: 'center', padding: '2rem', fontSize: 13, color: COLORS.muted }}>Loading…</div>}
        {!loading && transcripts.length === 0 && (
          <div style={{ textAlign: 'center', padding: '2rem', fontSize: 13, color: COLORS.muted }}>No transcripts attached yet.</div>
        )}
        {!loading && transcripts.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {transcripts.map(t => {
              const isOpen = openId === t.id;
              return (
                <div key={t.id} style={{ background: '#f8fafc', border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: '10px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button onClick={() => setOpenId(isOpen ? null : t.id)}
                      style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title || '(untitled)'}</div>
                      <div style={{ fontSize: 11, color: COLORS.muted }}>{t.source} · {formatDate(t.created_at)}</div>
                    </button>
                    <button onClick={() => setOpenId(isOpen ? null : t.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 12 }}>{isOpen ? 'Hide' : 'View'}</button>
                    <button onClick={() => handleDelete(t.id)} title="Delete transcript" style={{ background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 11, fontWeight: 600 }}>Delete</button>
                  </div>
                  {isOpen && (
                    <div style={{ fontSize: 12, color: '#374151', background: COLORS.white, border: '1px solid #e2e8f0', borderRadius: 6, padding: '10px 12px', marginTop: 8, whiteSpace: 'pre-wrap', maxHeight: 360, overflowY: 'auto', lineHeight: 1.6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                      {t.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
