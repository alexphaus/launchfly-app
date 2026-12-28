// src/app/lifeos/layout.tsx
// The calm shell. Same app, same session, same data — the only difference from
// /copilot is the theme flag on the root and the display face it loads.
//
// Kept as a second front door on purpose: two personas want the same three tabs
// to feel like different products, and the only way to know which one gets
// opened daily is to have both installed.
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import '../copilot/copilot.css';

// Served from the repo, not fetched from Google: see ../copilot/layout.tsx.
const sora = localFont({
  src: [
    { path: '../fonts/sora-latin.woff2', weight: '400' },
    { path: '../fonts/sora-latin.woff2', weight: '600' },
    { path: '../fonts/sora-latin.woff2', weight: '700' },
  ],
  variable: '--cp-font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { absolute: 'Life OS' },
  description: 'One thing to do each morning, with the work already done, and the honest number on whether it was the right call.',
  manifest: '/lifeos/manifest.webmanifest',
  icons: { icon: '/lifeos/icon-192.png', apple: '/lifeos/apple-touch-icon.png' },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Life OS' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#EEF1F7',
};

export default function LifeosLayout({ children }: { children: React.ReactNode }) {
  return <div className={`cp-root ${sora.variable}`} data-theme="soft">{children}</div>;
}
