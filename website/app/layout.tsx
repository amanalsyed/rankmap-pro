import type { Metadata } from 'next';
import { Poppins } from 'next/font/google';
import RampifyTracker from '@/components/analytics/RampifyTracker';
import SiteGoogleAnalytics from '@/components/analytics/SiteGoogleAnalytics';
import ConditionalSiteChrome from '@/components/ConditionalSiteChrome';
import { SEO, SITE } from '@/content/site';
import './globals.css';

/** Self-hosted by Next.js at build time: no request to Google Fonts, no render-blocking CSS. */
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-poppins',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: SEO.title,
    template: `%s | ${SITE.name}`,
  },
  description: SEO.description,
  keywords: [
    'local SEO Chrome extension',
    'GMB audit tool',
    'local SEO',
    'Google Maps',
    'GBP audit',
    'Google Business Profile',
    'rank check',
    'lead finder',
    'no website leads',
    'Chrome extension',
    'local SEO tools',
  ],
  authors: [{ name: SITE.name, url: SITE.url }],
  creator: SITE.name,
  publisher: SITE.name,
  openGraph: {
    title: SEO.title,
    description: SEO.description,
    url: SITE.url,
    siteName: SITE.name,
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: SEO.title,
    description: SEO.description,
  },
  alternates: {
    canonical: SITE.url,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon-48x48.png', type: 'image/png', sizes: '48x48' },
      { url: '/icons/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.ico',
    apple: { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
  manifest: '/manifest.json',
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: 'YM0j-1A0k3PGll0-6CUYePonQ2v6sriSWazeqcHFsDA',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body>
        <ConditionalSiteChrome>{children}</ConditionalSiteChrome>
        <SiteGoogleAnalytics />
        <RampifyTracker />
      </body>
    </html>
  );
}
