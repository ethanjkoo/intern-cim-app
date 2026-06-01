'use client';
import { COLORS } from '../lib/colors';

function NavBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return <button onClick={onClick} className="nav-btn">{label}</button>;
}

type NavbarProps = {
  view: 'dashboard' | 'deal';
  dealName: string;
  onNewDeal: () => void;
  onBackToDashboard: () => void;
};

export default function Navbar({ view, dealName, onNewDeal, onBackToDashboard }: NavbarProps) {
  return (
    <div style={{
      background: `linear-gradient(135deg, ${COLORS.navy} 0%, ${COLORS.navyLight} 100%)`,
      padding: '0 1.75rem',
      display: 'flex',
      alignItems: 'center',
      height: 58,
      gap: 8,
      position: 'sticky',
      top: 0,
      zIndex: 99,
      borderBottom: '1px solid rgba(255,255,255,0.06)',
      boxShadow: '0 2px 20px rgba(10,31,61,0.3)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginRight: 12 }}>
        <img src="/logo.png" alt="AAG" style={{ width: 30, height: 30, borderRadius: 6, objectFit: 'contain' }} />
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 14, letterSpacing: 0.4, lineHeight: 1.2 }}>Ardent Advisory</div>
          <div style={{ color: '#6b8cba', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>CIM Pipeline</div>
        </div>
      </div>
      <div style={{ width: 1, height: 28, background: 'rgba(255,255,255,0.1)', margin: '0 8px' }} />

      {view === 'deal' ? (
        <>
          <NavBtn label="← Deals" onClick={onBackToDashboard} />
          <span style={{ color: '#6b8cba', fontSize: 12 }}>/ {dealName || 'New Deal'}</span>
        </>
      ) : (
        <NavBtn label="All Deals" onClick={onBackToDashboard} />
      )}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
        <NavBtn label="Contacts" onClick={() => { window.location.href = '/contacts'; }} />
        <NavBtn label="Weekly Review" onClick={() => { window.location.href = '/review'; }} />
        <NavBtn label="Activity Log" onClick={() => { window.location.href = '/log'; }} />
        <NavBtn label="Settings" onClick={() => { window.location.href = '/settings'; }} />
        <NavBtn label="+ New Deal" onClick={onNewDeal} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8, paddingLeft: 12, borderLeft: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ width: 30, height: 30, borderRadius: 6, background: COLORS.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 700 }}>E</div>
          <span style={{ color: '#a0b4cc', fontSize: 12 }}>Ethan</span>
        </div>
      </div>
    </div>
  );
}
