// src/app/copilot2/layout.tsx
// The Copilot: Today, Money, You. Same session, same database and the same routes
// as the older layouts at /copilot and /lifeos, which are kept and not worked on.
//
// `cp2-root` is what the last block of copilot.css hangs on: the look of this
// app and no other. The soft theme alone is not enough to scope it, because
// /lifeos wears that too.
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
  title: { absolute: 'Copilot' },
  description: 'Know days before when your balance won’t cover the next bill, by how much, and who owes you enough to fix it.',
  manifest: '/copilot2/manifest.webmanifest',
  icons: { icon: '/lifeos/icon-192.png', apple: '/lifeos/apple-touch-icon.png' },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Copilot' },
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

export default function Copilot2Layout({ children }: { children: React.ReactNode }) {
  return <div className={`cp-root cp2-root ${sora.variable}`} data-theme="soft">{children}</div>;
}
