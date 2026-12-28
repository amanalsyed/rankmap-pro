export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? '';

/** GA loads only on production builds with a measurement ID configured. */
export function isAnalyticsEnabled(): boolean {
  if (process.env.NODE_ENV !== 'production') return false;
  return Boolean(GA_MEASUREMENT_ID);
}

/** Rampify site tracker (first-party, no cookies). Loads on production builds only. */
export const RAMPIFY_SITE_ID = 'c2468518-164c-451f-80fe-003282ca425b';
export const RAMPIFY_TRACKER_SRC = 'https://www.rampify.dev/tracker.js';

export function isRampifyEnabled(): boolean {
  return process.env.NODE_ENV === 'production';
}

type GtagFn = (...args: unknown[]) => void;

declare global {
  interface Window {
    gtag?: GtagFn;
    rampify?: { trackConversion?: (event: { label: string }) => void };
  }
}

/** Records a conversion in Rampify (only the label is sent). */
export function trackRampifyConversion(label: string): void {
  if (typeof window === 'undefined' || !isRampifyEnabled()) return;
  window.rampify?.trackConversion?.({ label });
}

export function trackEvent(eventName: string, params?: Record<string, string>): void {
  if (typeof window === 'undefined' || !isAnalyticsEnabled()) return;
  window.gtag?.('event', eventName, params);
}

export function trackInstallClick(location: string): void {
  trackEvent('install_click', { location });
  trackRampifyConversion('install');
}

export function trackCheckoutClick(location: string): void {
  trackEvent('checkout_click', { location });
  trackRampifyConversion('purchase_checkout_click');
}

export function trackContactSubmit(): void {
  trackEvent('contact_submit', { location: 'contact_form' });
  trackRampifyConversion('contact');
}
