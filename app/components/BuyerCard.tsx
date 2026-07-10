'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import type { Buyer, NdaBucket } from '../types';
import type { Templates } from '../lib/defaultSettings';

export const MOVE_OPTS: Record<NdaBucket, { label: string; color: string; bg: string }> = {
  signed:   { label: 'Signed',   color: '#065f46', bg: '#d1fae5' },
  cimSent:  { label: 'CIM Sent', color: '#0e7490', bg: '#cffafe' },
  redlined: { label: 'Redlined',  color: '#1e40af', bg: '#dbeafe' },
  declined: { label: 'Declined',  color: '#991b1b', bg: '#fef2f2' },
  safebox:  { label: 'Safebox',   color: '#c2410c', bg: '#fff7ed' },
  noReply:  { label: 'No Reply',  color: '#475569', bg: '#f1f5f9' },
};

export function ColHeader({ text, count, color, bg, action }: {
  text: string; count: number; color: string; bg: string; action?: React.ReactNode;
}) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: action ? 6 : 0 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color, background: bg, padding: '2px 7px', borderRadius: 5, textTransform: 'uppercase', letterSpacing: '0.4px' }}>{text}</div>
        <div style={{ fontSize: 11, color: COLORS.muted }}>{count} buyer{count !== 1 ? 's' : ''}</div>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function NdaEmpty({ msg }: { msg: string }) {
  return (
    <div style={{ fontSize: 12, color: COLORS.muted, padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: `1px solid ${COLORS.border}` }}>{msg}</div>
  );
}

type BuyerCardProps = {
  b: Buyer;
  i: number;
  bg: string;
  border: string;
  avatarBg: string;
  bucket: NdaBucket;
  draggingBuyerId: number | null;
  movingBuyer: number | null;
  dragBuyerRef: React.MutableRefObject<{ buyerId: number; sourceBucket: NdaBucket } | null>;
  onResend: (i: number) => void;
  onCompose: (emailType: keyof Templates, i: number) => void;
  onOpenRedlineModal: (i: number, decision: 'accept' | 'decline') => void;
  onViewEmailChain: (i: number) => void;
  onMoveBuyer: (buyerId: number, target: NdaBucket) => void;
  onUnpinBuyer: (buyerId: number) => void;
  onSetMovingBuyer: (id: number | null) => void;
  onSetDraggingBuyerId: (id: number | null) => void;
  onSetDragOverBucket: (bucket: NdaBucket | null) => void;
  onDismissNewReply?: (buyerId: number) => void;
  hideEmailActions?: boolean;
};

function BuyerCard({
  b, i, bg, border, avatarBg, bucket,
  draggingBuyerId, movingBuyer, dragBuyerRef,
  onResend, onCompose, onOpenRedlineModal, onViewEmailChain,
  onMoveBuyer, onUnpinBuyer, onSetMovingBuyer,
  onSetDraggingBuyerId, onSetDragOverBucket,
  onDismissNewReply,
  hideEmailActions,
}: BuyerCardProps) {
  const btnBase: React.CSSProperties = { fontSize: 11, padding: '6px 0', borderRadius: 8, cursor: 'pointer', border: 'none', fontWeight: 600, flex: 1 };
  const isThisDragging = draggingBuyerId === b.id;

  return (
    <div style={{ background: bg, borderRadius: 12, border: isThisDragging ? '2px solid #2563eb' : `1px solid ${border}`, overflow: 'hidden', opacity: isThisDragging ? 0.35 : 1, transition: 'opacity 0.1s, border 0.1s' }}>

      {/* Drag handle */}
      <div
        draggable={!!b.id}
        onDragStart={e => {
          const id = b.id!;
          dragBuyerRef.current = { buyerId: id, sourceBucket: bucket };
          e.dataTransfer.effectAllowed = 'move';
          requestAnimationFrame(() => {
            if (dragBuyerRef.current?.buyerId === id) onSetDraggingBuyerId(id);
          });
        }}
        onDragEnd={() => { dragBuyerRef.current = null; onSetDraggingBuyerId(null); onSetDragOverBucket(null); }}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', cursor: b.id ? 'grab' : 'default', background: 'rgba(0,0,0,0.025)', borderBottom: `1px solid ${border}`, userSelect: 'none' }}>
        <span style={{ color: '#d1d5db', fontSize: 11, lineHeight: 1, flexShrink: 0 }}>⠿</span>
        <div style={{ width: 28, height: 28, borderRadius: 7, background: avatarBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{(b.name || '?')[0].toUpperCase()}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: COLORS.navy, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
            {b.name}
            {b.lastReplyHasAttachment && <span title="Reply has attachment" style={{ fontSize: 9, color: '#0e7490', flexShrink: 0, fontWeight: 700, letterSpacing: 0.3 }}>ATT</span>}
          </div>
          <div style={{ fontSize: 10, color: COLORS.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.company || b.email}</div>
        </div>
      </div>

      {/* Card body */}
      <div style={{ padding: '10px 12px 12px' }}>
        {b.pinned && (
          <div style={{ fontSize: 9, fontWeight: 700, color: '#7c3aed', letterSpacing: 0.4, marginBottom: 8 }}>MANUALLY SET</div>
        )}

        {b.hasNewReply && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fef9c3', border: '1px solid #fde047', borderRadius: 5, padding: '2px 6px', marginBottom: 6 }}>
            <span style={{ fontSize: 9, fontWeight: 700, color: '#854d0e', letterSpacing: 0.3 }}>Reply</span>
            {onDismissNewReply && b.id && (
              <button
                onClick={e => { e.stopPropagation(); onDismissNewReply(b.id!); }}
                style={{ fontSize: 9, color: '#92400e', background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 1, fontWeight: 700 }}
              >✕</button>
            )}
          </div>
        )}

        {!hideEmailActions && bucket === 'noReply' && (
          b.teaserStatus === 'sent' ? (
            <div style={{ display: 'flex', gap: 5 }}>
              <button onClick={() => onResend(i)} style={{ ...btnBase, background: COLORS.navy, color: '#fff' }}>Resend</button>
              <button onClick={() => onCompose('followup', i)} style={{ ...btnBase, background: '#0e7490', color: '#fff' }}>Follow Up</button>
            </div>
          ) : (
            // Added but never contacted — resend/follow-up make no sense yet.
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 5, padding: '3px 6px', letterSpacing: 0.4, textAlign: 'center' }}>
                TEASER NOT SENT
              </div>
              <button onClick={() => onCompose('teaser', i)} style={{ ...btnBase, background: COLORS.accent, color: '#fff' }}>Send Teaser</button>
            </div>
          )
        )}

        {bucket === 'signed' && (
          <div style={{ display: 'flex', gap: 5 }}>
            {b.cimStatus === 'sent' ? (
              <div style={{ ...btnBase, flex: 1, background: '#dcfce7', color: '#166534', textAlign: 'center', lineHeight: '28px', borderRadius: 8, fontSize: 11, fontWeight: 600 }}>✓ CIM Sent</div>
            ) : !hideEmailActions ? (
              <button onClick={() => onCompose('cim', i)} style={{ ...btnBase, background: COLORS.green, color: '#fff' }}>Send CIM</button>
            ) : null}
            {!hideEmailActions && (
              <button onClick={() => onCompose('followup', i)} style={{ ...btnBase, background: '#0e7490', color: '#fff' }}>Follow Up</button>
            )}
          </div>
        )}

        {!hideEmailActions && bucket === 'cimSent' && (
          <button onClick={() => onCompose('followup', i)} style={{ ...btnBase, width: '100%', background: '#0e7490', color: '#fff' }}>Follow Up</button>
        )}

        {bucket === 'redlined' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {!b.lastReplyHasAttachment && (
              <div style={{ fontSize: 10, fontWeight: 700, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, padding: '4px 8px', letterSpacing: 0.3 }}>
                NO ATTACHMENT
              </div>
            )}
            {!hideEmailActions && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => onOpenRedlineModal(i, 'accept')} style={{ ...btnBase, background: COLORS.green, color: '#fff' }}>Accept</button>
                <button onClick={() => onOpenRedlineModal(i, 'decline')} style={{ ...btnBase, background: COLORS.red, color: '#fff' }}>Decline</button>
              </div>
            )}
          </div>
        )}

        {!hideEmailActions && bucket === 'declined' && (
          <button onClick={() => onCompose('thankyou', i)} style={{ ...btnBase, width: '100%', background: COLORS.purple, color: '#fff' }}>Send Thank You</button>
        )}

        {!hideEmailActions && bucket === 'safebox' && (
          <button onClick={() => onCompose('followup', i)} style={{ ...btnBase, width: '100%', background: '#0e7490', color: '#fff' }}>Follow Up</button>
        )}

        {/* Email chain preview */}
        {b.lastReplyAt && (
          <div style={{ marginTop: 6 }}>
            <button onClick={() => onViewEmailChain(i)}
              style={{ width: '100%', fontSize: 11, padding: '5px 0', borderRadius: 8, border: `1px solid ${border}`, background: 'rgba(0,0,0,0.02)', color: '#0369a1', cursor: 'pointer', fontWeight: 600 }}>
              View Replies
            </button>
          </div>
        )}

        {/* Move controls */}
        {b.id && (
          <div style={{ marginTop: 8 }}>
            {movingBuyer === b.id ? (
              <div style={{ background: 'rgba(0,0,0,0.03)', borderRadius: 8, padding: '8px 10px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: COLORS.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Move to column</div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(Object.keys(MOVE_OPTS) as NdaBucket[]).filter(t => t !== bucket).map(t => (
                    <button key={t} onClick={() => onMoveBuyer(b.id!, t)}
                      style={{ fontSize: 10, padding: '4px 8px', borderRadius: 10, border: 'none', cursor: 'pointer', fontWeight: 600, background: MOVE_OPTS[t].bg, color: MOVE_OPTS[t].color }}>
                      {MOVE_OPTS[t].label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  {b.pinned && (
                    <button onClick={() => onUnpinBuyer(b.id!)}
                      style={{ fontSize: 10, padding: '4px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, cursor: 'pointer', background: '#fff', color: COLORS.muted, fontWeight: 600 }}>
                      Let sync control
                    </button>
                  )}
                  <button onClick={() => onSetMovingBuyer(null)}
                    style={{ fontSize: 10, padding: '4px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, cursor: 'pointer', background: '#fff', color: COLORS.muted }}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => onSetMovingBuyer(b.id ?? null)}
                style={{ width: '100%', fontSize: 11, padding: '6px 0', borderRadius: 8, border: `1px solid ${border}`, background: 'rgba(0,0,0,0.02)', color: b.pinned ? '#7c3aed' : COLORS.muted, cursor: 'pointer', fontWeight: 600 }}>
                {b.pinned ? 'Pinned · Move column' : 'Move to column'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default React.memo(BuyerCard);
