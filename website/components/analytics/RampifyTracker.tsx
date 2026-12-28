'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { RAMPIFY_SITE_ID, RAMPIFY_TRACKER_SRC, isRampifyEnabled } from '@/lib/analytics';

/** Rampify visit tracker: production only, excluded from /admin like GA. */
export default function RampifyTracker() {
  const pathname = usePathname();

  if (!isRampifyEnabled()) return null;
  if (pathname?.startsWith('/admin')) return null;

  return (
    <Script
      id="rampify-tracker"
      src={RAMPIFY_TRACKER_SRC}
      data-site-id={RAMPIFY_SITE_ID}
      strategy="afterInteractive"
    />
  );
}
