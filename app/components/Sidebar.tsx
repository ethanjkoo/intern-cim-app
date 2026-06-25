'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { navGuard } from '../lib/navGuard';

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

  // Warn before leaving in-progress unsaved work (e.g. a new deal being built).
  // Returns true if the navigation should be blocked.
  const blockedByGuard = (e: React.MouseEvent) => {
    if (navGuard.isDirty() && !confirm('You have an unsaved deal. Leave without saving?')) {
      e.preventDefault();
      return true;
    }
    return false;
  };

  const handleNewDeal = (e: React.MouseEvent) => {
    if (blockedByGuard(e)) return;
    // On the deals dashboard the page is already mounted — navigating would refresh
    // the whole page. Signal the page to open a new deal in-place instead.
    if (pathname === '/') {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('open-new-deal'));
    }
    // On another page, let the Link soft-navigate to /?new=true (no preventDefault).
  };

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
      {/* Logo removed for now — gradient accent line kept as top divider */}
      <div style={{ padding: '20px 16px 16px' }}>
        <div style={{ height: 2, background: 'linear-gradient(135deg, #1e3a6e 0%, #0891b2 100%)', borderRadius: 1 }} />
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, padding: '10px 10px 0' }}>
        {NAV_ITEMS.map(item => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={blockedByGuard}
              className={`nav-link${active ? ' nav-link--active' : ''}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div style={{ padding: '12px 10px 16px', borderTop: '1px solid #f3f4f6' }}>
        <Link href="/?new=true" onClick={handleNewDeal} className="btn-new-deal">
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
            <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          New Deal
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 8 }}>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: 'linear-gradient(135deg, #1e3a6e 0%, #0891b2 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#fff', fontWeight: 700, flexShrink: 0 }}>E</div>
          <span style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>Ethan</span>
        </div>
      </div>
    </aside>
  );
}
