# Spec 4deb01c9: Legacy JavaScript

Rampify feature spec `4deb01c9-f9e9-4579-97bd-5e29a19e182a` for rankmappro.com.
Source: SEO scan (Lighthouse PageSpeed opportunity). Type: optimization. Priority: normal. Severity: low.
Dashboard: https://www.rampify.dev/clients/e7b1e80d-eb5b-46f6-b40f-5ca8b9bc7204/features/4deb01c9-f9e9-4579-97bd-5e29a19e182a

## Problem

Polyfills and transforms let older browsers use new JavaScript features, but many aren't needed in
modern browsers. Lighthouse flags legacy JavaScript on the homepage (`/`):

- Estimated savings: 12 KiB
- Performance score: 98/100 (mobile)
- File: `/_next/static/chunks/117-*.js` (11,910 wasted bytes)
- Polyfills found: `Array.prototype.at`, `Array.prototype.flat`, `Array.prototype.flatMap`,
  `Object.fromEntries`, `Object.hasOwn`, `String.prototype.trimEnd`, `String.prototype.trimStart`

Fix instructions: change the JavaScript build so it doesn't polyfill or transpile Baseline features,
unless older browsers must be supported. Re-scan to verify.

References:
- https://web.dev/articles/baseline-and-polyfills
- https://developer.chrome.com/docs/performance/insights/legacy-javascript

## Task (current)

- [ ] `152add6a` Fix: Legacy JavaScript (frontend)

## Acceptance criteria

- [ ] `dfff31dc` Legacy JavaScript no longer flagged by Lighthouse (a re-scan confirms the
  opportunity is resolved or no longer affects performance)

## Notes

- `website/package.json` already has a modern `browserslist` (Chrome/Edge/Firefox 111, Safari 16.4),
  added on Dec 24. Next.js 14 ignores it for these polyfills: `next/dist/client/app-index.js`
  always imports `next/dist/build/polyfills/polyfill-module`, which holds every polyfill listed above.
- Fix: on client builds, `website/next.config.mjs` points that module at
  `website/lib/polyfills-modern.js`. It keeps only `URL.canParse`, which Chrome 111 to 119 and
  Safari 16.4 lack and Next.js itself calls.
