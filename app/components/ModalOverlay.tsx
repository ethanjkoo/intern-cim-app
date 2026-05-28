'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import Spinner from './Spinner';
import type { Modal, Buyer, Deal } from '../types';
import type { Templates, Company } from '../lib/defaultSettings';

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
        <div style={{ ...boxStyle, maxWidth: 620 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.navy }}>New Deal</div>
              <div style={{ fontSize: 12, color: COLORS.muted }}>How would you like to manage this deal&apos;s buyers?</div>
            </div>
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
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
        <div style={boxStyle} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#1e40af', letterSpacing: 0.2 }}>{icons[modal.emailType]}</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>{labels[modal.emailType]} Email</div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>Preview of what buyers will receive</div>
              </div>
            </div>
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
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

  if (modal.type === 'send_success') {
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

  if (modal.type === 'send_error') {
    return (
      <div style={overlayStyle} onClick={() => setModal(null)}>
        <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, color: '#dc2626', margin: '0 auto 16px' }}>✕</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#991b1b', marginBottom: 8 }}>Failed to send emails</div>
          <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
            Could not connect to Zoho. Check your credentials in settings and try again.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>Close</button>
            <button onClick={() => setModal({ type: 'send_confirm', count: ctx.teaserSelected.size })} style={{ background: COLORS.red, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Retry</button>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'email_templates') {
    return (
      <div style={overlayStyle} onClick={() => setModal(null)}>
        <div style={{ ...boxStyle, maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#1e40af', margin: '0 auto 16px' }}>Email</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.navy, marginBottom: 8 }}>Edit Email Templates</div>
          <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: '1.5rem', lineHeight: 1.7 }}>
            Email templates are managed in Settings. Changes apply to all deals.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>Cancel</button>
            <a href="/settings?tab=templates" style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: 'pointer', fontWeight: 600, textDecoration: 'none' }}>
              Go to Settings →
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'compose') {
    const { emailType, buyerIndex } = modal;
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
        <div style={{ ...boxStyle, maxWidth: 600 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.navy }}>Compose — {emailLabels[emailType]}</div>
              {buyer && <div style={{ fontSize: 12, color: COLORS.muted }}>To: {buyer.name} &lt;{buyer.email}&gt;</div>}
            </div>
            <button onClick={() => setModal(null)} disabled={ctx.composeSending} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8 }}>✕</button>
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

          {!buyer?.zohoRecordId && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: '0.75rem', fontSize: 12, color: '#991b1b' }}>
              This buyer is not linked to a CRM record — email cannot be sent via Zoho.
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setModal(null)} disabled={ctx.composeSending}
              style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: 'pointer', color: COLORS.text, opacity: ctx.composeSending ? 0.5 : 1 }}>Cancel</button>
            <button onClick={ctx.onSendCompose} disabled={ctx.composeSending || !buyer?.zohoRecordId || stdFileMissing}
              style={{ background: (buyer?.zohoRecordId && !stdFileMissing) ? COLORS.accent : '#94a3b8', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: (buyer?.zohoRecordId && !ctx.composeSending && !stdFileMissing) ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', gap: 8 }}>
              {ctx.composeSending && <Spinner light />}
              {ctx.composeSending ? 'Sending…' : `Send to ${buyer?.name ?? 'buyer'}`}
            </button>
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
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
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

  if (modal.type === 'resend_all_confirm') {
    const noReplyBuyerList = ctx.buyers.filter(b => !b.replyType && b.teaserStatus === 'sent');
    const { subject, body } = ctx.resolveTemplate('teaser');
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
            <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16, color: COLORS.muted, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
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

  return null;
}
