import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const websiteDir = path.dirname(fileURLToPath(import.meta.url));
const nextDir = path.dirname(require.resolve('next/package.json'));
const modernPolyfills = path.join(websiteDir, 'lib', 'polyfills-modern.js');

// Enforced Content-Security-Policy: only directives that can't block anything the site
// loads today (no framing by other sites, no plugins, no <base> or form hijacking).
const contentSecurityPolicy = [
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ');

// Fuller allowlist of every source the site loads, sent as Report-Only: browsers log
// anything it would block to the console but block nothing. Once it stays quiet,
// it can be merged into the enforced policy above. Inline scripts and styles stay
// allowed because the pages are static (no per-request nonce) and Next.js inlines both.
const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://*.googletagmanager.com https://www.rampify.dev",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com https://*.google-analytics.com https://*.googletagmanager.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.rampify.dev",
  'frame-src https://www.youtube-nocookie.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'Content-Security-Policy-Report-Only', value: contentSecurityPolicyReportOnly },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The repo has a second package-lock.json at its root (the Chrome extension).
  // Keep the website as its own root so Next doesn't guess.
  outputFileTracingRoot: websiteDir,
  experimental: {
    // Put the site's CSS in <style> tags in the HTML instead of separate
    // <link rel="stylesheet"> files, so the first paint doesn't wait on extra
    // requests (Lighthouse: render-blocking requests, network dependency tree).
    inlineCss: true,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  async redirects() {
    return [
      // Blog screenshots moved to WebP (each now under 100 KB).
      {
        source: '/blog/rankmap-pro-gbp-audit-report.jpg',
        destination: '/blog/rankmap-pro-gbp-audit-report.webp',
        permanent: true,
      },
      {
        source: '/blog/rankmap-pro-maps-results-gmb-audit-check-rank.jpg',
        destination: '/blog/rankmap-pro-maps-results-gmb-audit-check-rank.webp',
        permanent: true,
      },
    ];
  },
  webpack(config, { isServer }) {
    if (!isServer) {
      // Next.js always bundles its legacy polyfills for the browser, ignoring browserslist.
      // Swap them for the one our supported browsers still need (see lib/polyfills-modern.js).
      config.resolve.alias = {
        ...config.resolve.alias,
        [path.join(nextDir, 'dist', 'build', 'polyfills', 'polyfill-module')]: modernPolyfills,
      };
    }
    return config;
  },
};

export default nextConfig;
