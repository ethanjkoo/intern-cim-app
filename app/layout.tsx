import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { TemplatesProvider } from './context/TemplatesContext';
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
  title: "Ardent CIM Pipeline",
  description: "CIM Deal Pipeline — Ardent Advisory Group",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <TemplatesProvider>
          {children}
        </TemplatesProvider>
      </body>
    </html>
  );
}