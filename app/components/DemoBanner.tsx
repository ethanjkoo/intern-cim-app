'use client';
import { useState } from 'react';
import { COLORS } from '../lib/colors';

/**
 * Shown on every page when DEMO_MODE is on. Two jobs: make it unambiguous that
 * nothing here is real, and give a visitor who has clicked the data into a mess a
 * way back to the seeded state without waiting for a cold start.
 */
export default function DemoBanner() {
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
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
      padding: '10px 24px', background: '#fef3c7', borderBottom: '1px solid #fcd34d',
      fontSize: 13, color: '#92400e',
    }}>
      <span style={{
        fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase',
        background: '#92400e', color: COLORS.white, padding: '2px 8px', borderRadius: 4,
      }}>
        Demo
      </span>
      <span style={{ flex: 1, minWidth: 240 }}>
        Sample data only. The CRM directory, outbound email and inbound replies are all
        simulated — nothing is sent and no Zoho account is connected.
      </span>
      <button
        onClick={reset}
        disabled={resetting}
        style={{
          background: 'transparent', border: '1px solid #92400e', color: '#92400e',
          padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600,
          cursor: resetting ? 'default' : 'pointer', opacity: resetting ? 0.6 : 1,
        }}
      >
        {resetting ? 'Resetting…' : 'Reset demo data'}
      </button>
    </div>
  );
}
