'use client';
import { useState } from 'react';
import { useTemplates, type Templates } from '../context/TemplatesContext';

export default function Settings() {
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [activeTab, setActiveTab] = useState<'company' | 'templates' | 'integrations'>('company');
  const [testEmailState, setTestEmailState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [testEmailMessage, setTestEmailMessage] = useState('');
  const [activeTemplate, setActiveTemplate] = useState<keyof Templates>('teaser');
  const { templates, company, updateTemplate, updateCompany, saveSettings } = useTemplates();

  const handleSave = async () => {
    setSaveState('saving');
    try {
      await saveSettings();
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 3000);
    } catch {
      setSaveState('error');
      setTimeout(() => setSaveState('idle'), 3000);
    }
  };

  const handleTestEmail = async () => {
    setTestEmailState('loading');
    setTestEmailMessage('');
    try {
      const res = await fetch('/api/test-email', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setTestEmailState('success');
        setTestEmailMessage(data.message);
      } else {
        setTestEmailState('error');
        setTestEmailMessage(data.error || 'Unknown error');
      }
    } catch {
      setTestEmailState('error');
      setTestEmailMessage('Network error — could not reach the server');
    }
  };

  const tabs = [
    { id: 'company', label: '🏢 Company Info', sublabel: 'Branding & signature' },
    { id: 'templates', label: '✉️ Email Templates', sublabel: 'Customize emails' },
    { id: 'integrations', label: '🔌 Integrations', sublabel: 'Test connections' },
  ];

  const templateTabs: { id: keyof Templates; label: string; color: string; bg: string; note?: string }[] = [
    { id: 'teaser',         label: '📤 Teaser',          color: '#185fa5', bg: '#e6f1fb' },
    { id: 'nda',            label: '🤝 NDA',             color: '#6b21a8', bg: '#f3e8ff' },
    { id: 'cim',            label: '📋 CIM',             color: '#27500a', bg: '#f0f7ee' },
    { id: 'thankyou',       label: '🙏 Thank You',       color: '#92400e', bg: '#fef3c7' },
    { id: 'followup',       label: '↩ Follow-Up',        color: '#0e7490', bg: '#ecfeff' },
    { id: 'redline_accept', label: '✅ Accept Redlines',  color: '#065f46', bg: '#d1fae5', note: 'Subject auto-set as reply to original redline email' },
    { id: 'redline_decline',label: '❌ Decline Redlines', color: '#991b1b', bg: '#fef2f2', note: 'Subject auto-set as reply to original redline email' },
  ];

  const saveBtnLabel = saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? '✓ Saved!' : saveState === 'error' ? '✗ Error' : '💾 Save Settings';
  const saveBtnBg = saveState === 'saved' ? '#27500a' : saveState === 'error' ? '#7f1d1d' : '#0f2548';

  return (
    <main style={{ minHeight: '100vh', background: '#f4f6f9', fontFamily: "'Segoe UI', sans-serif" }}>

      {/* Navbar */}
      <div style={{ background: '#0f2548', padding: '0 2rem', display: 'flex', alignItems: 'center', height: 56, gap: 12, position: 'sticky', top: 0, zIndex: 100 }}>
        <img src="/logo.png" alt="Ardent Advisory Group" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'contain' }} />
        <span style={{ color: '#fff', fontWeight: 600, fontSize: 15 }}>Ardent Advisory Group</span>
        <span style={{ color: '#6b8cba', fontSize: 13 }}>
          / <a href="/" style={{ background: 'transparent', border: '1px solid #2a5298', borderRadius: 8, padding: '5px 12px', fontSize: 13, cursor: 'pointer', color: '#a0b4cc', textDecoration: 'none' }}>Deals</a>
        </span>
        <span style={{ color: '#6b8cba', fontSize: 13 }}>/ Settings</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#2a5298', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#fff', fontWeight: 600 }}>E</div>
          <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
        </div>
      </div>

      <div style={{ maxWidth: 860, margin: '0 auto', padding: '2rem 1rem' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f2548', margin: 0 }}>Settings</h1>
            <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>Configure company info and email templates</p>
          </div>
          <button onClick={handleSave} disabled={saveState === 'saving'}
            style={{ background: saveBtnBg, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, cursor: saveState === 'saving' ? 'not-allowed' : 'pointer', fontWeight: 600, transition: 'background 0.2s', opacity: saveState === 'saving' ? 0.7 : 1 }}>
            {saveBtnLabel}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 16 }}>

          {/* Sidebar */}
          <div style={{ width: 200, flexShrink: 0 }}>
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
              {tabs.map((tab, i) => (
                <div key={tab.id} onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  style={{ padding: '12px 14px', cursor: 'pointer', borderBottom: i < tabs.length - 1 ? '1px solid #f3f4f6' : 'none', background: activeTab === tab.id ? '#f0f4ff' : '#fff', borderLeft: activeTab === tab.id ? '3px solid #0f2548' : '3px solid transparent', transition: 'all 0.15s' }}>
                  <div style={{ fontSize: 13, fontWeight: activeTab === tab.id ? 600 : 400, color: activeTab === tab.id ? '#0f2548' : '#374151' }}>{tab.label}</div>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{tab.sublabel}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Main content */}
          <div style={{ flex: 1 }}>

            {/* Company Info Tab */}
            {activeTab === 'company' && (
              <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🏢</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Company Information</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>Used in email signatures and branding</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {([
                    { label: 'Company name', key: 'name', placeholder: 'Ardent Advisory Group' },
                    { label: 'Website', key: 'website', placeholder: 'www.ardentadvisory.com' },
                    { label: 'Phone number', key: 'phone', placeholder: '+1 (555) 000-0000' },
                    { label: 'Address', key: 'address', placeholder: '123 Main St, Suite 100, New York, NY 10001' },
                  ] as const).map(field => (
                    <div key={field.key}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>{field.label}</label>
                      <input
                        value={company[field.key]}
                        onChange={e => updateCompany(field.key, e.target.value)}
                        placeholder={field.placeholder}
                        style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa', color: '#374151', boxSizing: 'border-box' }}
                      />
                    </div>
                  ))}

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                      Email signature
                      <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400, marginLeft: 6 }}>Use [Signature] in templates to insert this</span>
                    </label>
                    <textarea
                      value={company.signature}
                      onChange={e => updateCompany('signature', e.target.value)}
                      style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', background: '#fafafa', color: '#374151', resize: 'vertical', height: 100, lineHeight: 1.7, boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb', marginTop: '1rem' }}>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Signature preview</div>
                  <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                    {company.signature}
                    {company.phone && `\n${company.phone}`}
                    {company.website && `\n${company.website}`}
                  </div>
                </div>
              </div>
            )}

            {/* Email Templates Tab */}
            {activeTab === 'templates' && (
              <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.25rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>✉️</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Email Templates</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>Customize the emails sent at each stage</div>
                  </div>
                </div>

                {/* Template selector — two rows */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {templateTabs.slice(0, 5).map(t => (
                      <button key={t.id} onClick={() => setActiveTemplate(t.id)}
                        style={{ flex: 1, fontSize: 11, padding: '8px 4px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${activeTemplate === t.id ? t.color : '#e5e7eb'}`, background: activeTemplate === t.id ? t.bg : '#fff', color: activeTemplate === t.id ? t.color : '#374151', fontWeight: activeTemplate === t.id ? 600 : 400 }}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {templateTabs.slice(5).map(t => (
                      <button key={t.id} onClick={() => setActiveTemplate(t.id)}
                        style={{ flex: 1, fontSize: 11, padding: '8px 4px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${activeTemplate === t.id ? t.color : '#e5e7eb'}`, background: activeTemplate === t.id ? t.bg : '#fff', color: activeTemplate === t.id ? t.color : '#374151', fontWeight: activeTemplate === t.id ? 600 : 400 }}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Note for auto-subject templates */}
                {templateTabs.find(t => t.id === activeTemplate)?.note && (
                  <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: '8px 12px', marginBottom: '1rem', fontSize: 12, color: '#0369a1' }}>
                    ℹ️ {templateTabs.find(t => t.id === activeTemplate)!.note}
                  </div>
                )}

                {/* Subject */}
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Subject line</label>
                  <input
                    value={templates[activeTemplate].subject}
                    onChange={e => updateTemplate(activeTemplate, 'subject', e.target.value)}
                    style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', color: '#374151', background: '#fafafa', boxSizing: 'border-box' }}
                  />
                </div>

                {/* Body */}
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Email body</label>
                  <textarea
                    value={templates[activeTemplate].body}
                    onChange={e => updateTemplate(activeTemplate, 'body', e.target.value)}
                    style={{ width: '100%', fontSize: 13, padding: '10px 12px', borderRadius: 8, border: '1px solid #e5e7eb', outline: 'none', resize: 'vertical', height: 220, lineHeight: 1.7, color: '#374151', background: '#fafafa', boxSizing: 'border-box' }}
                  />
                </div>

                {/* Placeholders */}
                <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem', fontSize: 12, color: '#6b7280', lineHeight: 1.8 }}>
                  <strong style={{ color: '#374151' }}>Available placeholders:</strong><br />
                  <span style={{ fontFamily: 'monospace', background: '#e5e7eb', padding: '1px 5px', borderRadius: 4 }}>[Deal Name]</span> — replaced with the deal name<br />
                  <span style={{ fontFamily: 'monospace', background: '#e5e7eb', padding: '1px 5px', borderRadius: 4 }}>[Buyer Name]</span> — replaced with each buyer's name<br />
                  <span style={{ fontFamily: 'monospace', background: '#e5e7eb', padding: '1px 5px', borderRadius: 4 }}>[Signature]</span> — replaced with your email signature
                </div>

                {/* Live preview */}
                <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e5e7eb' }}>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Live preview</div>
                  <div style={{ fontSize: 12, color: '#374151', marginBottom: 8 }}>
                    <strong>Subject:</strong> {templates[activeTemplate].subject
                      .replace(/\[Deal Name\]/g, 'Acme Manufacturing Co.')
                      .replace(/\[Buyer Name\]/g, 'John Smith')}
                  </div>
                  <div style={{ fontSize: 12, color: '#374151', lineHeight: 1.8, whiteSpace: 'pre-wrap', borderTop: '1px solid #e5e7eb', paddingTop: 8 }}>
                    {templates[activeTemplate].body
                      .replace(/\[Deal Name\]/g, 'Acme Manufacturing Co.')
                      .replace(/\[Buyer Name\]/g, 'John Smith')
                      .replace(/\[Signature\]/g, company.signature)}
                  </div>
                </div>
              </div>
            )}

            {/* Integrations Tab */}
            {activeTab === 'integrations' && (
              <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1.5rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e8eef7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🔌</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#0f2548' }}>Integrations</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>Verify your email pipeline is working</div>
                  </div>
                </div>

                <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#0f2548' }}>Zoho CRM Connection</div>
                      <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>Verifies OAuth token and CRM access</div>
                    </div>
                    <button onClick={handleTestEmail} disabled={testEmailState === 'loading'}
                      style={{ background: testEmailState === 'loading' ? '#e5e7eb' : '#0f2548', color: testEmailState === 'loading' ? '#9ca3af' : '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: testEmailState === 'loading' ? 'not-allowed' : 'pointer' }}>
                      {testEmailState === 'loading' ? 'Testing…' : 'Test Zoho Connection'}
                    </button>
                  </div>
                  {testEmailState === 'success' && (
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>✓</span> {testEmailMessage}
                    </div>
                  )}
                  {testEmailState === 'error' && (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>✗</span> {testEmailMessage}
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      <style>{`
        button:hover { opacity: 0.9; }
        input:focus, textarea:focus { border-color: #2a5298 !important; }
      `}</style>
    </main>
  );
}
