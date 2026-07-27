'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import type { Buyer } from '../types';

function Chk({ active, color, onClick, disabled }: { active: boolean; color: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      width: 22, height: 22, borderRadius: 5, border: `1.5px solid ${active ? color : '#cbd5e1'}`,
      background: active ? color : '#fff', cursor: disabled ? 'not-allowed' : 'pointer',
      fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      color: active ? '#fff' : 'transparent', padding: 0, transition: 'all 0.1s', flexShrink: 0,
    }}>✓</button>
  );
}

type Props = {
  buyers: Buyer[];
  setBuyers: React.Dispatch<React.SetStateAction<Buyer[]>>;
  trackingSearch: string;
  setTrackingSearch: (s: string) => void;
  updateBuyerField: (buyerId: number, field: string, value: string) => void;
  updateBuyerFields: (buyerId: number, fields: Partial<Pick<Buyer, 'teaserStatus' | 'ndaStatus' | 'cimStatus'>>) => void;
  onDeleteBuyer: (buyerId: number) => Promise<boolean>;
  onBack: () => void;
  onNext: () => void;
};

export default function ManualTrackingTable({
  buyers, setBuyers, trackingSearch, setTrackingSearch,
  updateBuyerField, updateBuyerFields, onDeleteBuyer, onBack, onNext,
}: Props) {
  const q = trackingSearch.toLowerCase();
  const filteredBuyers = trackingSearch
    ? buyers.filter(b => b.name.toLowerCase().includes(q) || b.email.toLowerCase().includes(q) || (b.company || '').toLowerCase().includes(q))
    : buyers;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Tracking</div>
          <div style={{ fontSize: 12, color: COLORS.muted }}>Update buyer statuses</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={async () => {
              const toMark = filteredBuyers.filter(b => b.id && b.teaserStatus !== 'sent');
              await Promise.all(toMark.map(b => updateBuyerFields(b.id!, {
                teaserStatus: 'sent',
                ndaStatus: b.ndaStatus === 'none' ? 'sent' : b.ndaStatus,
              })));
            }}
            style={{ fontSize: 12, padding: '6px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: '#fff', color: COLORS.navy, cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap' as const }}
          >
            Check All Sent
          </button>
          <div style={{ position: 'relative' }}>
            <input
              value={trackingSearch}
              onChange={e => setTrackingSearch(e.target.value)}
              placeholder="Search buyers…"
              style={{ fontSize: 13, padding: '7px 12px', paddingRight: trackingSearch ? 30 : 12, borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, width: 220 }}
            />
            {trackingSearch && (
              <button onClick={() => setTrackingSearch('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: COLORS.muted, fontSize: 14, padding: 0, lineHeight: 1 }}>✕</button>
            )}
          </div>
          <span style={{ fontSize: 12, color: COLORS.muted, whiteSpace: 'nowrap' as const }}>
            {trackingSearch ? `${filteredBuyers.length} of ${buyers.length}` : `${buyers.length} buyer${buyers.length !== 1 ? 's' : ''}`}
          </span>
        </div>
      </div>

      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ overflowX: 'auto', border: `1px solid ${COLORS.border}`, borderRadius: 10, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                {['Name', 'Company', 'Email', 'Sent', 'Signed', 'Declined', 'CIM', ''].map(h => (
                  <th key={h} style={{ textAlign: h === 'Sent' || h === 'Signed' || h === 'Declined' || h === 'CIM' ? 'center' : 'left', padding: '10px 12px', fontWeight: 600, color: COLORS.muted, fontSize: 11, textTransform: 'uppercase' as const, letterSpacing: 0.5, borderBottom: `1px solid ${COLORS.border}`, whiteSpace: 'nowrap' as const }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {buyers.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: COLORS.muted, fontSize: 13 }}>No buyers added yet. Go back to add buyers.</td>
                </tr>
              )}
              {filteredBuyers.length === 0 && buyers.length > 0 && (
                <tr>
                  <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: COLORS.muted, fontSize: 13 }}>No buyers match &quot;{trackingSearch}&quot;</td>
                </tr>
              )}
              {filteredBuyers.map((b, i) => {
                const outreachSent = b.teaserStatus === 'sent';
                const ndaSigned = b.ndaStatus === 'nda_signed';
                const ndaDeclined = b.ndaStatus === 'declined';
                return (
                  <tr key={b.id ?? i} style={{ borderBottom: i < filteredBuyers.length - 1 ? `1px solid ${COLORS.border}` : 'none', background: COLORS.white }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: COLORS.navy, whiteSpace: 'nowrap' as const }}>{b.name}</td>
                    <td style={{ padding: '10px 12px', color: COLORS.muted, fontSize: 12 }}>{b.company || '—'}</td>
                    <td style={{ padding: '10px 12px', color: COLORS.muted, fontSize: 12 }}>{b.email}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <Chk active={outreachSent} color="#0891b2" disabled={!b.id}
                        onClick={() => b.id && updateBuyerFields(b.id, outreachSent
                          ? { teaserStatus: 'pending', ndaStatus: b.ndaStatus === 'sent' ? 'none' : b.ndaStatus }
                          : { teaserStatus: 'sent', ndaStatus: b.ndaStatus === 'none' ? 'sent' : b.ndaStatus }
                        )} />
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <Chk active={ndaSigned} color="#059669" disabled={!b.id}
                        onClick={() => b.id && updateBuyerField(b.id, 'ndaStatus', ndaSigned ? 'sent' : 'nda_signed')} />
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <Chk active={ndaDeclined} color="#dc2626" disabled={!b.id}
                        onClick={() => b.id && updateBuyerField(b.id, 'ndaStatus', ndaDeclined ? 'sent' : 'declined')} />
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <Chk active={b.cimStatus === 'sent'} color="#7c3aed" disabled={!b.id}
                        onClick={() => b.id && updateBuyerField(b.id, 'cimStatus', b.cimStatus === 'sent' ? 'none' : 'sent')} />
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <button onClick={async () => {
                        if (b.id) {
                          if (!confirm(`Remove ${b.name} from this deal? Their history will also be deleted.`)) return;
                          if (!(await onDeleteBuyer(b.id))) return;
                          setBuyers(prev => prev.filter(x => x.id !== b.id));
                        } else {
                          setBuyers(prev => prev.filter(x => x !== b));
                        }
                      }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 14, padding: '2px 6px' }}>✕</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {buyers.some(b => !b.id) && (
          <div style={{ fontSize: 11, color: '#92400e', marginTop: 6 }}>Some buyers are unsaved — go back and re-enter the step to save them first.</div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
        <button onClick={onNext} style={{ background: COLORS.navy, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>View Summary →</button>
      </div>
    </div>
  );
}
