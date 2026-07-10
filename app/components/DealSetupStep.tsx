'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import type { Deal } from '../types';

type Props = {
  dealMode: 'automatic' | 'manual' | 'hybrid';
  dealName: string;
  setDealName: (n: string) => void;
  dealColor: string;
  setDealColor: (c: string) => void;
  dealEmoji: string;
  setDealEmoji: (e: string) => void;
  dealLogo: string;
  setDealLogo: (l: string) => void;
  teaserFile: File | null;
  setTeaserFile: (f: File) => void;
  cimFile: File | null;
  setCimFile: (f: File) => void;
  ndaFile: File | null;
  setNdaFile: (f: File) => void;
  activeDeal: Deal | null;
  segmenterRef: React.MutableRefObject<Intl.Segmenter | null>;
  onNext: () => void;
};

export default function DealSetupStep({
  dealMode, dealName, setDealName, dealColor, setDealColor,
  dealEmoji, setDealEmoji, dealLogo, setDealLogo,
  teaserFile, setTeaserFile, cimFile, setCimFile, ndaFile, setNdaFile,
  activeDeal, segmenterRef, onNext,
}: Props) {
  const COLORS_LIST = ['#2563eb','#7c3aed','#059669','#0891b2','#d97706','#dc2626','#db2777','#475569','#0a1f3d'];

  const colorPicker = (
    <div style={{ flex: 1, minWidth: 200 }}>
      <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Card color</label>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {COLORS_LIST.map(c => (
          <button key={c} onClick={() => setDealColor(dealColor === c ? '' : c)}
            style={{ width: 26, height: 26, borderRadius: '50%', background: c, border: 'none', cursor: 'pointer', flexShrink: 0,
              outline: dealColor === c ? `2px solid ${c}` : 'none', outlineOffset: 2, boxShadow: dealColor === c ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : 'none' }} />
        ))}
      </div>
    </div>
  );

  const logoInputId = dealMode === 'automatic' ? 'logo-input-auto' : 'logo-input-manual';

  const iconPicker = (
    <div style={{ flex: 1, minWidth: 200 }}>
      <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal icon</label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {(dealEmoji || dealLogo) && (
          <div style={{ width: 32, height: 32, borderRadius: 8, background: dealLogo ? '#fff' : '#e2e8f0', border: `1px solid ${COLORS.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, overflow: 'hidden', flexShrink: 0 }}>
            {dealLogo ? <img src={dealLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : dealEmoji}
          </div>
        )}
        <input value={dealEmoji} onChange={e => { const val = e.target.value; if (!val) { setDealEmoji(''); setDealLogo(''); return; } const seg = segmenterRef.current ?? new Intl.Segmenter(); const segs = [...seg.segment(val)]; setDealEmoji(segs[segs.length - 1]?.segment ?? ''); setDealLogo(''); }} placeholder="🏭 emoji"
          style={{ width: 80, fontSize: 13, padding: '6px 8px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text, textAlign: 'center' }} />
        <span style={{ fontSize: 11, color: COLORS.muted }}>or</span>
        <button onClick={() => document.getElementById(logoInputId)?.click()}
          style={{ fontSize: 11, padding: '6px 10px', borderRadius: 8, border: `1px solid ${COLORS.border}`, background: '#fafafa', color: COLORS.text, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          {dealLogo ? 'Image set' : 'Upload image'}
        </button>
        <input id={logoInputId} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={e => {
            const f = e.target.files?.[0]; if (!f) return;
            const reader = new FileReader();
            reader.onload = ev => {
              const src = ev.target?.result as string;
              // Downscale before storing: the data URL goes into the deals row and is
              // re-downloaded with every GET /api/deals — a raw phone photo would bloat
              // the dashboard payload by megabytes. The card slot renders at ~90px.
              const img = new Image();
              img.onload = () => {
                const MAX = 180;
                const scale = Math.min(1, MAX / Math.max(img.width, img.height));
                if (scale === 1 && src.length < 200_000) { setDealLogo(src); setDealEmoji(''); return; }
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
                // PNG keeps logo transparency; at ≤180px the size is fine.
                setDealLogo(canvas.toDataURL('image/png'));
                setDealEmoji('');
              };
              img.onerror = () => { setDealLogo(src); setDealEmoji(''); };
              img.src = src;
            };
            reader.readAsDataURL(f);
            e.target.value = '';
          }} />
        {(dealEmoji || dealLogo) && <button onClick={() => { setDealEmoji(''); setDealLogo(''); }} style={{ fontSize: 11, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}>✕</button>}
      </div>
    </div>
  );

  if (dealMode === 'automatic') {
    const canProceed = !!dealName && !!(teaserFile || activeDeal?.teaserFile) && !!(cimFile || activeDeal?.cimFile) && !!(ndaFile || activeDeal?.ndaFile);
    const docs = [
      { label: 'Teaser CIM', sublabel: 'initial outreach', id: 'teaser-input', file: teaserFile, setter: setTeaserFile, existing: activeDeal?.teaserFile },
      { label: 'NDA Template', sublabel: 'interested buyers', id: 'nda-input', file: ndaFile, setter: setNdaFile, existing: activeDeal?.ndaFile },
      { label: 'Full CIM', sublabel: 'post-NDA', id: 'cim-input', file: cimFile, setter: setCimFile, existing: activeDeal?.cimFile },
    ];
    return (
      <div>
        <div style={{ marginBottom: '1.25rem' }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Upload Documents</div>
          <div style={{ fontSize: 12, color: COLORS.muted }}>Upload your Teaser, NDA, and full CIM</div>
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: COLORS.red }}>*</span></label>
          <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
            style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
        </div>

        <div style={{ display: 'flex', gap: 16, marginBottom: '1rem', flexWrap: 'wrap' }}>
          {colorPicker}
          {iconPicker}
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Documents <span style={{ color: COLORS.red }}>*</span></label>
          {docs.map(doc => (
            <div key={doc.id} onClick={() => document.getElementById(doc.id)?.click()}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', marginBottom: 6, borderRadius: 8,
                border: `1px dashed ${doc.file ? COLORS.green : doc.existing ? '#f59e0b' : '#cbd5e1'}`,
                background: doc.file ? '#f0fdf4' : doc.existing ? '#fffbeb' : '#fafafa', cursor: 'pointer' }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.navy, flexShrink: 0 }}>{doc.label}</span>
              <span style={{ fontSize: 11, color: COLORS.muted, flexShrink: 0 }}>· {doc.sublabel}</span>
              <span style={{ fontSize: 11, flex: 1, textAlign: 'right', color: doc.file ? '#166534' : doc.existing ? '#92400e' : '#94a3b8', fontWeight: doc.file || doc.existing ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>
                {doc.file ? doc.file.name : doc.existing ? doc.existing : 'click to attach'}
              </span>
              <input id={doc.id} type="file" accept=".pdf,.doc,.docx" style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; if (f) doc.setter(f); e.target.value = ''; }} />
            </div>
          ))}
        </div>

        <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 12px', marginBottom: '1.25rem', fontSize: 11, color: '#92400e' }}>
          Documents are only sent when you explicitly trigger it
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onNext} disabled={!canProceed}
            style={{ background: canProceed ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, fontWeight: 600, cursor: canProceed ? 'pointer' : 'not-allowed' }}>
            Add Buyers →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Deal Setup</div>
        <div style={{ fontSize: 12, color: COLORS.muted }}>{dealMode === 'hybrid' ? "Name your deal — you'll send and sync replies here" : 'Name your deal and set a color or icon'}</div>
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <label style={{ fontSize: 12, color: COLORS.text, fontWeight: 600, display: 'block', marginBottom: 6 }}>Deal name <span style={{ color: COLORS.red }}>*</span></label>
        <input value={dealName} onChange={e => setDealName(e.target.value)} placeholder="e.g. Acme Manufacturing Co."
          style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', background: '#fafafa', color: COLORS.text }} />
      </div>

      <div style={{ display: 'flex', gap: 16, marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        {colorPicker}
        {iconPicker}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button onClick={onNext} disabled={!dealName}
          style={{ background: dealName ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, fontWeight: 600, cursor: dealName ? 'pointer' : 'not-allowed' }}>
          Add Buyers →
        </button>
      </div>
    </div>
  );
}
