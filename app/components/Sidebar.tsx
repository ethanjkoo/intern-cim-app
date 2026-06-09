'use client';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { label: 'Deals',        href: '/' },
  { label: 'Contacts',     href: '/contacts' },
  { label: 'Review',       href: '/review' },
  { label: 'Activity Log', href: '/log' },
  { label: 'Lab',          href: '/lab' },
  { label: 'Settings',     href: '/settings' },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside style={{
      width: 224,
      minHeight: '100vh',
      position: 'fixed',
      top: 0,
      left: 0,
      background: '#FFFFFF',
      borderRight: '1px solid #e5e7eb',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 100,
      fontFamily: "var(--font-geist-sans), sans-serif",
    }}>
      {/* Logo with gradient accent line */}
      <div style={{ padding: '20px 16px 16px', display: 'flex', flexDirection: 'column', gap: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <img src="/logo2.png" alt="AAG" style={{ height: 80, width: 'auto', objectFit: 'contain' }} />
        </div>
        <div style={{ height: 2, background: 'linear-gradient(135deg, #1e3a6e 0%, #0891b2 100%)', borderRadius: 1, marginTop: 12 }} />
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, padding: '10px 10px 0' }}>
        {NAV_ITEMS.map(item => {
          const active = item.href === '/' ? pathname === '/' : pathname === item.href;
          return (
            <a
              key={item.href}
              href={item.href}
              className={`nav-link${active ? ' nav-link--active' : ''}`}
            >
              {item.label}
            </a>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div style={{ padding: '12px 10px 16px', borderTop: '1px solid #f3f4f6' }}>
        <a href="/?new=true" className="btn-new-deal">
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
            <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          New Deal
        </a>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 8 }}>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: 'linear-gradient(135deg, #1e3a6e 0%, #0891b2 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#fff', fontWeight: 700, flexShrink: 0 }}>E</div>
          <span style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>Ethan</span>
        </div>
      </div>
    </aside>
  );
}
