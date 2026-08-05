import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { TemplatesProvider } from './context/TemplatesContext';
import { validateSession, seedAdminUser } from './lib/auth';
import Sidebar from './components/Sidebar';
import DemoBanner from './components/DemoBanner';
import { DEMO_MODE, DEMO_SESSION_TOKEN } from './lib/demo';
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CIM Pipeline",
  description: "CIM Deal Pipeline — Ardent Advisory Group",
};

let seeded = false;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (!seeded) { seedAdminUser(); seeded = true; }

  const pathname = (await headers()).get('x-pathname') ?? '/';
  const isPublicPath =
    pathname === '/login' ||
    pathname.startsWith('/api/auth/');

  let username = '';
  if (!isPublicPath) {
    const cookieStore = await cookies();
    // In demo mode fall back to the seeded token. Middleware normally supplies it,
    // but this closes the gap on a request that reached the layout without one —
    // a redirect to /login would be a dead end, since /login bounces back here.
    const token = cookieStore.get('session')?.value ?? (DEMO_MODE ? DEMO_SESSION_TOKEN : undefined);
    const user = token ? validateSession(token) : null;

    if (!user) {
      redirect('/login');
    }
    username = user.username;
  }

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body suppressHydrationWarning>
        <TemplatesProvider>
          {isPublicPath ? children : (
            <>
              <Sidebar username={username} />
              <div style={{ marginLeft: 224 }}>
                {DEMO_MODE && <DemoBanner />}
                {children}
              </div>
            </>
          )}
        </TemplatesProvider>
      </body>
    </html>
  );
}
