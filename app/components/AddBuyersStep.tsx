'use client';
import React from 'react';
import { COLORS } from '../lib/colors';
import type { Buyer, CrmContact } from '../types';

type Props = {
  buyers: Buyer[];
  setBuyers: React.Dispatch<React.SetStateAction<Buyer[]>>;
  dealMode: 'automatic' | 'manual' | 'hybrid';
  crmContacts: CrmContact[];
  setCrmContacts: React.Dispatch<React.SetStateAction<CrmContact[]>>;
  crmSearch: string;
  setCrmSearch: React.Dispatch<React.SetStateAction<string>>;
  crmPage: number;
  crmHasMore: boolean;
  setCrmHasMore: React.Dispatch<React.SetStateAction<boolean>>;
  crmLoading: boolean;
  crmSelected: Map<string, CrmContact>;
  setCrmSelected: React.Dispatch<React.SetStateAction<Map<string, CrmContact>>>;
  crmAppending: boolean;
  crmDebounceRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  crmListRef: React.RefObject<HTMLDivElement | null>;
  buyerSource: 'crm' | 'campaign' | 'import';
  setBuyerSource: React.Dispatch<React.SetStateAction<'crm' | 'campaign' | 'import'>>;
  campaignLists: { listKey: string; name: string; subscriberCount: number }[];
  campaignListsLoading: boolean;
  selectedCampaignKey: string;
  setSelectedCampaignKey: React.Dispatch<React.SetStateAction<string>>;
  campaignContactsLoading: boolean;
  importFile: File | null;
  setImportFile: React.Dispatch<React.SetStateAction<File | null>>;
  importPreviewRows: { name: string; email: string; company: string }[];
  setImportPreviewRows: React.Dispatch<React.SetStateAction<{ name: string; email: string; company: string }[]>>;
  importError: string | null;
  setImportError: React.Dispatch<React.SetStateAction<string | null>>;
  loadCrmContacts: (pageNum: number, searchStr: string, append: boolean) => Promise<void>;
  loadCampaignLists: () => Promise<void>;
  loadCampaignContacts: (listKey: string) => Promise<void>;
  parseImportFile: (file: File) => Promise<void>;
  confirmImport: () => void;
  onBack: () => void;
  onNext: () => void | Promise<void>;
};

export default function AddBuyersStep({
  buyers, setBuyers, dealMode,
  crmContacts, setCrmContacts, crmSearch, setCrmSearch, crmPage,
  crmHasMore, setCrmHasMore, crmLoading, crmSelected, setCrmSelected,
  crmAppending, crmDebounceRef, crmListRef,
  buyerSource, setBuyerSource, campaignLists, campaignListsLoading,
  selectedCampaignKey, setSelectedCampaignKey, campaignContactsLoading,
  importFile, setImportFile, importPreviewRows, setImportPreviewRows,
  importError, setImportError,
  loadCrmContacts, loadCampaignLists, loadCampaignContacts,
  parseImportFile, confirmImport,
  onBack, onNext,
}: Props) {
  const addSelected = () => {
    const buyerEmails = new Set(buyers.map(b => b.email));
    const toAdd = Array.from(crmSelected.values())
      .filter(c => c.email && !buyerEmails.has(c.email))
      .map(c => ({ name: c.name, email: c.email, company: c.company, teaserStatus: 'pending' as const, ndaStatus: 'none' as const, cimStatus: 'none' as const, zohoRecordId: c.id, zohoModule: c.module }));
    setBuyers(prev => [...prev, ...toAdd]);
    setCrmSelected(new Map());
  };

  const handleCrmSearch = (val: string) => {
    setCrmSearch(val);
    if (crmDebounceRef.current) clearTimeout(crmDebounceRef.current);
    crmDebounceRef.current = setTimeout(() => loadCrmContacts(1, val, false), 400);
  };

  const toggleSelect = (contact: CrmContact) => {
    setCrmSelected(prev => {
      const next = new Map(prev);
      if (next.has(contact.email)) next.delete(contact.email);
      else next.set(contact.email, contact);
      return next;
    });
  };

  const switchSource = (src: 'crm' | 'campaign' | 'import') => {
    setBuyerSource(src);
    setCrmContacts([]);
    setCrmSelected(new Map());
    setCrmHasMore(false);
    setSelectedCampaignKey('');
    if (src === 'crm') {
      setCrmSearch('');
      loadCrmContacts(1, '', false);
    } else if (src === 'campaign') {
      if (campaignLists.length === 0) loadCampaignLists();
    }
  };

  const sources: ('crm' | 'campaign' | 'import')[] = ['crm', 'campaign', ...(dealMode === 'manual' ? ['import' as const] : [])];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 800, color: COLORS.navy }}>Add Buyers</div>
          <div style={{ fontSize: 12, color: COLORS.muted }}>{dealMode === 'manual' ? 'Import from Zoho CRM, a Campaigns list, or upload a file' : 'Import or use a Campaigns list'}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        {sources.map(src => (
          <button key={src} onClick={() => switchSource(src)}
            style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, border: `1px solid ${buyerSource === src ? COLORS.navy : COLORS.border}`, background: buyerSource === src ? COLORS.navy : COLORS.white, color: buyerSource === src ? '#fff' : COLORS.text, cursor: 'pointer', fontWeight: buyerSource === src ? 600 : 400 }}>
            {src === 'crm' ? 'From CRM' : src === 'campaign' ? 'From Campaign List' : 'Import File'}
          </button>
        ))}
      </div>

      {buyerSource === 'campaign' && (
        <div style={{ marginBottom: '0.75rem' }}>
          {campaignListsLoading && <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 0' }}>Loading campaign lists…</div>}
          {!campaignListsLoading && campaignLists.length === 0 && (
            <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 12px', background: '#fef3c7', borderRadius: 8, border: '1px solid #fcd34d' }}>
              No campaign lists found. Ensure <code>ZohoCampaigns.mailinglists.READ</code> scope is granted and reload.
              <button onClick={loadCampaignLists} style={{ marginLeft: 8, fontSize: 11, padding: '3px 8px', borderRadius: 6, border: `1px solid ${COLORS.border}`, background: '#fff', cursor: 'pointer' }}>Retry</button>
            </div>
          )}
          {!campaignListsLoading && campaignLists.length > 0 && (
            <select value={selectedCampaignKey} onChange={e => e.target.value && loadCampaignContacts(e.target.value)}
              style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', color: COLORS.text, background: '#fafafa', boxSizing: 'border-box' as const }}>
              <option value="">— Select a mailing list —</option>
              {campaignLists.map(l => (
                <option key={l.listKey} value={l.listKey}>{l.name} ({l.subscriberCount} subscribers)</option>
              ))}
            </select>
          )}
          {campaignContactsLoading && <div style={{ fontSize: 12, color: COLORS.muted, padding: '8px 0' }}>Loading subscribers…</div>}
        </div>
      )}

      {buyerSource === 'crm' && (
        <input
          value={crmSearch}
          onChange={e => handleCrmSearch(e.target.value)}
          placeholder="Search by name, email, or company…"
          style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: `1px solid ${COLORS.border}`, outline: 'none', marginBottom: '0.75rem', boxSizing: 'border-box' as const, color: COLORS.text }}
        />
      )}

      {buyerSource === 'import' ? (
        <div style={{ marginBottom: '1.25rem' }}>
          <div
            onClick={() => document.getElementById('import-file-input')?.click()}
            style={{ border: `2px dashed ${importFile ? COLORS.green : '#cbd5e1'}`, borderRadius: 10, padding: '20px', cursor: 'pointer', background: importFile ? '#f0fdf4' : '#fafafa', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: '0.75rem', textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: importFile ? '#166534' : COLORS.muted }}>
              {importFile ? importFile.name : 'Click to upload a file'}
            </div>
            <div style={{ fontSize: 11, color: COLORS.muted }}>Accepts .csv, .xlsx, or .xls — must have an email column</div>
            {importFile && <button onClick={e => { e.stopPropagation(); setImportFile(null); setImportPreviewRows([]); setImportError(null); }} style={{ fontSize: 11, color: COLORS.muted, background: 'none', border: 'none', cursor: 'pointer' }}>✕ Remove</button>}
            <input id="import-file-input" type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) { setImportFile(f); parseImportFile(f); } e.target.value = ''; }} />
          </div>
          {importError && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#991b1b', marginBottom: '0.75rem' }}>{importError}</div>
          )}
          {importPreviewRows.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.muted, marginBottom: 6 }}>{importPreviewRows.length} buyers detected — preview (first 5):</div>
              <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 10, overflow: 'hidden', marginBottom: '0.75rem' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc' }}>
                      {['Name', 'Email', 'Company'].map(h => (
                        <th key={h} style={{ textAlign: 'left', padding: '8px 12px', fontWeight: 600, color: COLORS.muted, borderBottom: `1px solid ${COLORS.border}` }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {importPreviewRows.slice(0, 5).map((r, i) => (
                      <tr key={i} style={{ borderBottom: i < Math.min(importPreviewRows.length, 5) - 1 ? `1px solid ${COLORS.border}` : 'none' }}>
                        <td style={{ padding: '8px 12px', color: COLORS.navy, fontWeight: 500 }}>{r.name || '—'}</td>
                        <td style={{ padding: '8px 12px', color: COLORS.text }}>{r.email}</td>
                        <td style={{ padding: '8px 12px', color: COLORS.muted }}>{r.company || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={confirmImport}
                  style={{ background: COLORS.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                  Add {importPreviewRows.length} Buyer{importPreviewRows.length !== 1 ? 's' : ''}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div ref={crmListRef} style={{ maxHeight: 280, overflowY: 'auto', border: `1px solid ${COLORS.border}`, borderRadius: 10, marginBottom: '0.75rem' }}>
            {crmLoading && <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: COLORS.muted }}>Loading…</div>}
            {!crmLoading && crmContacts.length === 0 && <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: COLORS.muted }}>No contacts found</div>}
            {!crmLoading && (() => {
              const buyerEmailSet = new Set(buyers.map(b => b.email));
              return crmContacts.map(c => {
                const selected = crmSelected.has(c.email ?? '');
                const already = buyerEmailSet.has(c.email ?? '');
                return (
                  <div key={c.id || c.email}
                    onClick={() => !already && toggleSelect(c)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderBottom: '1px solid #f8fafc', background: selected ? '#eff6ff' : '#fff', cursor: already ? 'not-allowed' : 'pointer', opacity: already ? 0.5 : 1 }}>
                    <input type="checkbox" checked={selected} readOnly disabled={already} style={{ width: 15, height: 15, accentColor: COLORS.accent, flexShrink: 0 }} />
                    <div style={{ width: 30, height: 30, borderRadius: 7, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy }}>{c.name}{already && <span style={{ fontSize: 11, color: COLORS.muted, fontWeight: 400, marginLeft: 6 }}>(already added)</span>}</div>
                      <div style={{ fontSize: 11, color: COLORS.muted }}>{c.company}{c.company && c.email && ' · '}{c.email}</div>
                    </div>
                  </div>
                );
              });
            })()}
            {crmAppending && <div style={{ padding: '10px', textAlign: 'center', fontSize: 12, color: COLORS.muted }}>Loading more…</div>}
            {!crmLoading && !crmAppending && crmHasMore && (
              <div style={{ padding: '10px', textAlign: 'center' }}>
                <button onClick={() => loadCrmContacts(crmPage + 1, crmSearch, true)} style={{ fontSize: 12, padding: '6px 16px', borderRadius: 7, border: `1px solid ${COLORS.border}`, background: '#fff', color: COLORS.navy, cursor: 'pointer' }}>Load more</button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <span style={{ fontSize: 12, color: COLORS.muted }}>{crmSelected.size > 0 ? `${crmSelected.size} selected` : 'No contacts selected'}</span>
            <button onClick={addSelected} disabled={crmSelected.size === 0} style={{ background: crmSelected.size > 0 ? COLORS.accent : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, cursor: crmSelected.size > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
              Add {crmSelected.size > 0 ? crmSelected.size : ''} Selected
            </button>
          </div>
        </>
      )}

      {buyers.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: '1.25rem' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.muted, marginBottom: 2 }}>Added ({buyers.length})</div>
          {buyers.map((b, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 10, padding: '10px 14px', border: `1px solid ${COLORS.border}` }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: COLORS.navy, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>{(b.name || '?')[0].toUpperCase()}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.navy }}>{b.name}</div>
                <div style={{ fontSize: 11, color: COLORS.muted }}>{b.company} · {b.email}</div>
              </div>
              <button onClick={async () => {
                if (b.id) {
                  // Persisted buyer — deleting cascades their reply history too.
                  if (!confirm(`Remove ${b.name} from this deal? Their reply history will also be deleted.`)) return;
                  await fetch(`/api/buyers/${b.id}`, { method: 'DELETE' });
                  setBuyers(prev => prev.filter(x => x.id !== b.id));
                } else {
                  // Unsaved buyer — functional update so rapid deletes can't act on a stale list.
                  setBuyers(prev => prev.filter(x => x !== b));
                }
              }} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 16 }}>✕</button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={{ background: 'transparent', border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', color: COLORS.text }}>← Back</button>
        {dealMode === 'automatic' ? (
          <button onClick={onNext} disabled={buyers.length === 0}
            style={{ background: buyers.length > 0 ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
            Review &amp; Send →
          </button>
        ) : (
          <button onClick={onNext} disabled={buyers.length === 0}
            style={{ background: buyers.length > 0 ? COLORS.navy : '#cbd5e1', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px', fontSize: 13, cursor: buyers.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 600 }}>
            Track Status →
          </button>
        )}
      </div>
    </div>
  );
}
