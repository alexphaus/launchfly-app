// src/app/copilot/layout.tsx
// Installable, mobile-first shell for the copilot vertical. Own manifest, own
// icons, own fonts. Body text inherits Inter from the root layout.
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './copilot.css';

// Served from the repo, not fetched from Google: next/font/google downloads at build
// time, and one failed download on the build machine fails the whole deploy.
const archivo = localFont({
  src: [
    { path: '../fonts/archivo-latin.woff2', weight: '500' },
    { path: '../fonts/archivo-latin.woff2', weight: '700' },
    { path: '../fonts/archivo-latin.woff2', weight: '800' },
  ],
  variable: '--cp-font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { absolute: 'Copilot' },
  description: 'One thing to do each morning, with the work already done, and the honest number on whether it was the right call.',
  manifest: '/copilot/manifest.webmanifest',
  icons: { icon: '/copilot/icon-192.png', apple: '/copilot/apple-touch-icon.png' },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Copilot' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#FAF8F4',
};

export default function CopilotLayout({ children }: { children: React.ReactNode }) {
  return <div className={`cp-root ${archivo.variable}`}>{children}</div>;
}
