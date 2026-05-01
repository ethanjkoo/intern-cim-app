'use client';
import { useState, useEffect } from 'react';

type Contact = {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
};

const NAVY = '#0a1f3d';
const NAVY_LIGHT = '#152d54';
const BORDER = '#e2e8f0';
const MUTED = '#64748b';
const BG = '#f0f2f7';

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    console.log('[Zoho CRM] Fetching contacts...');
    fetch('/zoho/contacts')
      .then(r => r.json())
      .then(data => {
        if (data.error) {
          console.error('[Zoho CRM] Error:', data.error);
          setError(data.error);
        } else {
          console.log(`[Zoho CRM] Loaded ${data.contacts.length} contacts`);
          setContacts(data.contacts);
        }
      })
      .catch(err => {
        console.error('[Zoho CRM] Network error:', err);
        setError('Could not reach the server.');
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = contacts.filter(c => {
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q)
    );
  });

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

      <div style={{ maxWidth: 860, margin: '0 auto', padding: '2rem 1.5rem' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: NAVY, margin: '0 0 4px', letterSpacing: -0.5 }}>
              Zoho Contacts
            </h1>
            <p style={{ fontSize: 13, color: MUTED, margin: 0 }}>
              {loading ? 'Loading…' : error ? 'Could not load contacts' : `${contacts.length} contacts from Zoho CRM`}
            </p>
          </div>
          <button
            onClick={() => { setLoading(true); setError(''); fetch('/zoho/contacts').then(r => r.json()).then(d => { if (d.error) setError(d.error); else setContacts(d.contacts); }).finally(() => setLoading(false)); }}
            style={{ fontSize: 12, padding: '8px 14px', borderRadius: 8, border: `1px solid ${BORDER}`, background: '#fff', color: NAVY, cursor: 'pointer', fontWeight: 500 }}
          >
            ↻ Refresh
          </button>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', marginBottom: '1.25rem' }}>
          <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#94a3b8' }}>🔍</span>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email, or company…"
            style={{
              width: '100%', fontSize: 13, padding: '10px 12px 10px 36px',
              borderRadius: 10, border: `1px solid ${BORDER}`, outline: 'none',
              background: '#fff', color: '#0f172a', boxSizing: 'border-box',
            }}
          />
          {search && (
            <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#94a3b8', lineHeight: 1 }}>✕</button>
          )}
        </div>

        {/* States */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[...Array(6)].map((_, i) => (
              <div key={i} style={{ background: '#fff', borderRadius: 10, padding: '14px 16px', border: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, background: '#f1f5f9', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ height: 13, background: '#f1f5f9', borderRadius: 4, width: '40%', marginBottom: 7 }} />
                  <div style={{ height: 11, background: '#f1f5f9', borderRadius: 4, width: '60%' }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '1.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>⚠️</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#991b1b', marginBottom: 4 }}>Could not load contacts</div>
            <div style={{ fontSize: 12, color: '#b91c1c' }}>{error}</div>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div style={{ textAlign: 'center', padding: '3rem 0', color: MUTED }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>👤</div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              {search ? 'No contacts match your search' : 'No contacts found in Zoho CRM'}
            </div>
          </div>
        )}

        {/* Contact list */}
        {!loading && !error && filtered.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {search && (
              <div style={{ fontSize: 12, color: MUTED, marginBottom: 4 }}>
                {filtered.length} result{filtered.length !== 1 ? 's' : ''} for "{search}"
              </div>
            )}
            {filtered.map(contact => (
              <div key={contact.id} style={{
                background: '#fff', borderRadius: 10, border: `1px solid ${BORDER}`,
                padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14,
              }}>
                {/* Avatar */}
                <div style={{
                  width: 38, height: 38, borderRadius: 9, background: NAVY, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 14, fontWeight: 700, color: '#fff',
                }}>
                  {contact.name.charAt(0).toUpperCase()}
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: NAVY, marginBottom: 2 }}>
                    {contact.name}
                  </div>
                  <div style={{ fontSize: 12, color: MUTED, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {contact.email && (
                      <a href={`mailto:${contact.email}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                        {contact.email}
                      </a>
                    )}
                    {contact.email && contact.company && <span style={{ color: '#cbd5e1' }}>·</span>}
                    {contact.company && <span>{contact.company}</span>}
                  </div>
                </div>

                {/* Title badge */}
                {contact.title && (
                  <span style={{
                    fontSize: 11, background: '#f1f5f9', color: MUTED,
                    padding: '3px 9px', borderRadius: 20, whiteSpace: 'nowrap', flexShrink: 0,
                  }}>
                    {contact.title}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`* { box-sizing: border-box; } body { margin: 0; }`}</style>
    </main>
  );
}
