'use client';
import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const u = username.trim();
    if (!u || !password) {
      setError('Please enter your username and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? 'Login failed. Please try again.');
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('A network error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0a1f3d 0%, #1e3a6e 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Segoe UI', sans-serif",
      padding: '1rem',
    }}>
      <div style={{
        background: '#ffffff',
        borderRadius: 16,
        padding: '2.5rem 2rem',
        width: '100%',
        maxWidth: 380,
        boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
      }}>
        {/* Logo + wordmark */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '2rem' }}>
          <img src="/logo.png" alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'contain' }} />
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0a1f3d', lineHeight: 1.2 }}>
              Ardent Advisory Group
            </div>
            <div style={{ fontSize: 11, color: '#64748b' }}>CIM Pipeline</div>
          </div>
        </div>

        <h1 style={{ fontSize: 20, fontWeight: 700, color: '#0a1f3d', margin: '0 0 4px' }}>
          Sign in
        </h1>
        <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 1.75rem' }}>
          Enter your credentials to access the pipeline.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <label style={labelStyle}>Username</label>
          <input
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            maxLength={50}
            style={inputStyle}
            placeholder="admin"
            disabled={loading}
          />

          <label style={{ ...labelStyle, marginTop: '1rem' }}>Password</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete="current-password"
            maxLength={128}
            style={inputStyle}
            placeholder="••••••••"
            disabled={loading}
          />

          {error && (
            <div style={{
              marginTop: '1rem',
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              borderRadius: 8,
              padding: '10px 12px',
              fontSize: 13,
              color: '#b91c1c',
              lineHeight: 1.5,
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: '1.5rem',
              width: '100%',
              background: loading ? '#94a3b8' : '#0a1f3d',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '12px',
              fontSize: 14,
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              transition: 'background 0.2s',
            }}
          >
            {loading && (
              <span style={{
                width: 14, height: 14,
                border: '2px solid #ffffff44',
                borderTop: '2px solid #fff',
                borderRadius: '50%',
                display: 'inline-block',
                animation: 'spin 0.8s linear infinite',
              }} />
            )}
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p style={{ marginTop: '1.5rem', fontSize: 11, color: '#94a3b8', textAlign: 'center', lineHeight: 1.6 }}>
          This system is for authorised Ardent Advisory Group personnel only.
          Unauthorised access is prohibited.
        </p>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: '#374151',
  marginBottom: 6,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  fontSize: 14,
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid #e2e8f0',
  outline: 'none',
  background: '#f8fafc',
  color: '#0f172a',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s',
};
