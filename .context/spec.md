# Specs: Render-blocking requests (34b46b98) + Network dependency tree (32008f18)

Source: Rampify feature specs for rankmappro.com, both auto-generated from a Lighthouse
scan on 2026-12-24 (mobile performance score 98/100). Affected page: `/`.

## Spec 34b46b98: Render-blocking requests

- Status: planned · Priority: normal · Type: optimization · Module: performance
- Dashboard: https://www.rampify.dev/clients/e7b1e80d-eb5b-46f6-b40f-5ca8b9bc7204/features/34b46b98-9a61-4d60-a4c7-f9cda4e22779

Requests are blocking the page's initial render, which may delay LCP. Deferring or
inlining can move these network requests out of the critical path.
Estimated savings: 150 ms.

Lighthouse details (blocking stylesheets on `/`):

| URL | Bytes | Wasted ms |
|---|---|---|
| /_next/static/css/e2f6eba9abb63f29.css | 5,061 | – |
| /_next/static/css/56f9542504622bf7.css | 5,372 | 175 |

### Task (current)
- c5753bd3 · Fix: Render-blocking requests (frontend, todo)

### Acceptance criterion
- 54922996 · Render-blocking requests no longer flagged by Lighthouse (re-scan confirms).

## Spec 32008f18: Network dependency tree

- Status: planned · Priority: normal · Type: optimization · Module: performance
- Dashboard: https://www.rampify.dev/clients/e7b1e80d-eb5b-46f6-b40f-5ca8b9bc7204/features/32008f18-dfd9-4ce9-9b2c-ec50cc78fd12

Avoid chaining critical requests by reducing the length of chains, reducing the download
size of resources, or deferring the download of unnecessary resources.

Lighthouse details: longest critical chain 500 ms:
`/` (HTML, 20,551 B) → `e2f6eba9abb63f29.css` (5,061 B, ends 500 ms) and
`56f9542504622bf7.css` (5,372 B, ends 460 ms). No origins preconnected; no other origins
are good preconnect candidates.

### Task (current)
- c3dad377 · Fix: Network dependency tree (frontend, todo)

### Acceptance criterion
- 1c7f37e0 · Network dependency tree no longer flagged by Lighthouse (re-scan confirms).

## Plan

Both findings are the same two stylesheets: the HTML has to download, then the browser
waits for two CSS files before it paints. Inlining the CSS into the HTML removes both the
blocking requests and the HTML → CSS chain.

- The site is Next.js App Router. Next 14's `experimental.optimizeCss` only works for the
  Pages Router, so it can't do this.
- Upgrade the website to Next.js 15 and turn on `experimental.inlineCss`, which puts the
  production CSS in `<style>` tags in the HTML instead of `<link rel="stylesheet">`.
- Next 15 makes route `params` async: update `app/blog/[slug]/page.tsx` to await them.
- Verify: `next build` passes, built HTML has no stylesheet links, pages render the same.
