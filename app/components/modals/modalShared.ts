import type React from 'react';
import { COLORS } from '../../lib/colors';

export const overlayStyle: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(10,31,61,0.6)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
  backdropFilter: 'blur(4px)',
};

export const boxStyle: React.CSSProperties = {
  background: COLORS.white, borderRadius: 16, padding: '1.75rem',
  width: '100%', maxWidth: 560, maxHeight: '85vh', overflowY: 'auto',
  boxShadow: '0 25px 80px rgba(10,31,61,0.25)',
  border: `1px solid ${COLORS.border}`,
};

export const xBtnStyle: React.CSSProperties = {
  background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: 16,
  color: COLORS.muted, width: 32, height: 32, borderRadius: 8,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};

export const cancelBtnStyle: React.CSSProperties = {
  background: '#f1f5f9', border: 'none', borderRadius: 8,
  padding: '10px 20px', fontSize: 13, cursor: 'pointer', color: COLORS.text,
};

export const EMAIL_LABELS: Record<string, string> = {
  teaser: 'Teaser Outreach', nda: 'NDA Request', cim: 'CIM Delivery',
  thankyou: 'Thank You', followup: 'Follow-Up',
  redline_accept: 'Accept Redlines', redline_decline: 'Decline Redlines',
};

export const EMAIL_ICONS: Record<string, string> = {
  teaser: 'T', nda: 'NDA', cim: 'CIM', thankyou: 'TY', followup: 'FU',
  redline_accept: 'ACC', redline_decline: 'DEC',
};
