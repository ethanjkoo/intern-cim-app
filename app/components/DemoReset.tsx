'use client';
import { useState } from 'react';

/**
 * Demo-only escape hatch. A visitor who has clicked the seeded data into a mess can
 * rebuild it without waiting for a cold start. It sits quietly in the sidebar rather
 * than in a banner across the top, so the app presents as the real tool.
 */
export default function DemoReset() {
  const [resetting, setResetting] = useState(false);

  const reset = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      if (!res.ok) throw new Error('reset failed');
      window.location.href = '/';
    } catch {
      setResetting(false);
    }
  };

  return (
    <button
      onClick={reset}
      disabled={resetting}
      title="Rebuild the sample dataset"
      style={{
        width: '100%',
        background: 'none',
        border: 'none',
        textAlign: 'left',
        cursor: resetting ? 'default' : 'pointer',
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: 600,
        padding: '4px 8px',
        borderRadius: 6,
        opacity: resetting ? 0.6 : 1,
      }}
    >
      {resetting ? 'Resetting…' : 'Reset demo data'}
    </button>
  );
}
