'use client';
import { COLORS } from '../lib/colors';

export default function Spinner({ light = false }: { light?: boolean }) {
  return (
    <span style={{
      width: 13, height: 13, display: 'inline-block',
      border: `2px solid ${light ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.15)'}`,
      borderTop: `2px solid ${light ? '#fff' : COLORS.navy}`,
      borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0,
    }} />
  );
}
