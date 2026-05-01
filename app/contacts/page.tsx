'use client';
import { useState, useEffect, useRef } from 'react';

type Contact = {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
  module: string;
};

const NAVY = '#0a1f3d';
const NAVY_LIGHT = '#152d54';
const BORDER = '#e2e8f0';
const MUTED = '#64748b';
const BG = '#f0f2f7';

const INDUSTRIES = [
  'Aerospace & Defense', 'Agriculture', 'Automotive', 'Business Services',
  'Consumer Products', 'Distribution', 'Energy', 'Financial Services',
  'Food & Beverage', 'Government & Public Sector', 'Healthcare',
  'Industrial Manufacturing', 'Insurance', 'Media & Entertainment',
  'Oil & Gas', 'Professional Services', 'Real Estate', 'Retail',
  'Technology', 'Telecommunications', 'Transportation & Logistics', 'Utilities',
];

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchContacts = async (pageNum: number, searchStr: string, industryStr: string, append: boolean) => {
    if (pageNum === 1) setLoading(true); else setLoadingMore(true);
    setError('');
    try {
      const params = new URLSearchParams({ per_page: '50', page: String(pageNum) });
      if (searchStr) params.set('search', searchStr);
      if (industryStr) params.set('industry', industryStr);
      const res = await fetch(`/zoho/contacts?${params}`);
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setContacts(prev => append ? [...prev, ...(data.contacts || [])] : (data.contacts || []));
        setHasMore(data.hasMore ?? false);
        setPage(pageNum);
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => { fetchContacts(1, '', '', false); }, []);

  const handleSearch = (value: string) => {
    setSearch(value);
    setIndustry('');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchContacts(1, value, '', false), 400);
  };

  const handleIndustry = (value: string) => {
    setIndustry(value);
    setSearch('');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    fetchContacts(1, '', value, false);
  };

  const loadMore = () => fetchContacts(page + 1, search, industry, true);

  return (
    <main style={{ minHeight: '100vh', background: BG, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>

      {/* Navbar */}
      <div style={{
        background: `linear-gradient(135deg, ${NAVY} 0%, ${NAVY_LIGHT} 100%)`,
        padding: '0 1.75rem', display: 'flex', alignItems: 'center',
        height: 58, gap: 12, position: 'sticky', top: 0, zIndex: 99,
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        boxShadow: '0 2px 20px rgba(10,31,61,0.3)',
      }}>
        <img src="/logo.png" alt="AAG" style={{ width: 30, height: 30, borderRadius: 6, objectFit: 'contain' }} />
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 14, lineHeight: 1.2 }}>Ardent Advisory</div>
          <div style={{ color: '#6b8cba', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>CIM Pipeline</div>
        </div>
        <div style={{ width: 1, height: 28, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
        <a href="/" style={{ color: '#a0b4cc', fontSize: 12, textDecoration: 'none' }}>← Deals</a>
        <span style={{ color: '#6b8cba', fontSize: 12 }}>/ Contacts</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 30, height: 30, borderRadius: 6, background: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 700 }}>E</div>
          <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: NAVY, margin: '0 0 4px', letterSpacing: -0.5 }}>Zoho Contacts</h1>
            <p style={{ fontSize: 13, color: MUTED, margin: 0 }}>
              {loading ? 'Loading…' : error ? 'Could not load contacts' : (
                <>Showing {contacts.length} contacts{hasMore ? ' — more available' : ''}</>
              )}
            </p>
          </div>
          <button
            onClick={() => fetchContacts(1, search, industry, false)}
            disabled={loading}
            style={{ fontSize: 12, padding: '8px 14px', borderRadius: 8, border: `1px solid ${BORDER}`, background: '#fff', color: NAVY, cursor: 'pointer', fontWeight: 500 }}
          >
            ↻ Refresh
          </button>
        </div>

        {/* Search + Industry filter */}
        <div style={{ display: 'flex', gap: 10, marginBottom: '1.5rem' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#94a3b8' }}>🔍</span>
            <input
              value={search}
              onChange={e => handleSearch(e.target.value)}
              placeholder="Search by name, email, or company…"
              style={{ width: '100%', fontSize: 13, padding: '10px 12px 10px 36px', borderRadius: 10, border: `1px solid ${BORDER}`, outline: 'none', background: '#fff', color: '#0f172a', boxSizing: 'border-box' }}
            />
            {search && (
              <button onClick={() => handleSearch('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#94a3b8', lineHeight: 1 }}>✕</button>
            )}
          </div>
          <select
            value={industry}
            onChange={e => handleIndustry(e.target.value)}
            style={{ fontSize: 13, padding: '10px 12px', borderRadius: 10, border: `1px solid ${BORDER}`, outline: 'none', background: '#fff', color: industry ? '#0f172a' : '#94a3b8', minWidth: 200, cursor: 'pointer' }}
          >
            <option value="">All Industries</option>
            {INDUSTRIES.map(ind => (
              <option key={ind} value={ind}>{ind}</option>
            ))}
          </select>
        </div>

        {/* Error state */}
        {!loading && error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '1.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>⚠️</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#991b1b', marginBottom: 4 }}>Could not load contacts</div>
            <div style={{ fontSize: 12, color: '#b91c1c' }}>{error}</div>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && contacts.length === 0 && (
          <div style={{ textAlign: 'center', padding: '3rem 0', color: MUTED }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>👤</div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              {search || industry ? 'No contacts match your filter' : 'No contacts found in Zoho CRM'}
            </div>
          </div>
        )}

        {/* Table */}
        {(loading || contacts.length > 0) && (
          <div style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: `1px solid ${BORDER}` }}>
                  {['Name', 'Company', 'Title', 'Email'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', fontSize: 11, fontWeight: 700, color: MUTED, textAlign: 'left', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && [...Array(10)].map((_, i) => (
                  <tr key={i} style={{ borderBottom: `1px solid #f8fafc` }}>
                    {[40, 30, 20, 35].map((w, j) => (
                      <td key={j} style={{ padding: '12px 16px' }}>
                        <div style={{ height: 12, background: '#f1f5f9', borderRadius: 4, width: `${w}%` }} />
                      </td>
                    ))}
                  </tr>
                ))}
                {!loading && contacts.map((c, i) => (
                  <tr key={c.id} style={{ borderBottom: i < contacts.length - 1 ? `1px solid #f8fafc` : 'none' }}
                    onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '11px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 30, height: 30, borderRadius: 7, background: NAVY, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: NAVY }}>{c.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '11px 16px', fontSize: 13, color: '#374151' }}>{c.company || '—'}</td>
                    <td style={{ padding: '11px 16px' }}>
                      {c.title
                        ? <span style={{ fontSize: 11, background: '#f1f5f9', color: MUTED, padding: '2px 8px', borderRadius: 20 }}>{c.title}</span>
                        : <span style={{ fontSize: 12, color: '#cbd5e1' }}>—</span>}
                    </td>
                    <td style={{ padding: '11px 16px' }}>
                      {c.email
                        ? <a href={`mailto:${c.email}`} style={{ fontSize: 13, color: '#2563eb', textDecoration: 'none' }}>{c.email}</a>
                        : <span style={{ fontSize: 12, color: '#cbd5e1' }}>—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Load more */}
        {!loading && !error && hasMore && (
          <div style={{ textAlign: 'center', marginTop: '1.25rem' }}>
            <button
              onClick={loadMore}
              disabled={loadingMore}
              style={{ fontSize: 13, padding: '10px 28px', borderRadius: 9, border: `1px solid ${BORDER}`, background: '#fff', color: NAVY, cursor: loadingMore ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: loadingMore ? 0.6 : 1 }}
            >
              {loadingMore ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>

      <style>{`* { box-sizing: border-box; } body { margin: 0; }`}</style>
    </main>
  );
}
