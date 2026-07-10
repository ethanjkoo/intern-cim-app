import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { TemplatesProvider } from './context/TemplatesContext';
import { validateSession, seedAdminUser } from './lib/auth';
import Sidebar from './components/Sidebar';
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
    const token = cookieStore.get('session')?.value;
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
                {children}
              </div>
            </>
          )}
        </TemplatesProvider>
      </body>
    </html>
  );
}
