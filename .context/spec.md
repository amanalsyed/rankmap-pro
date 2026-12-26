# Rampify specs for rankmappro.com (loaded 2026-12-26)

Project: c2468518-164c-451f-80fe-003282ca425b. Both specs come from the Rampify SEO scan ef21ec91, status planned, priority high.

---

## Spec 0dfdb576-1605-44e1-a928-0d22f77f989c: Add 192x192 and 512x512 PWA icons

- Type: optimization (seo_scan, missing_pwa_icons), severity high
- Why: Required for PWA installation and better mobile experience. Affects 2 URLs.
- How to fix: Create 192x192 and 512x512 PNG icons with purpose="any" and add them to manifest.json.
- Dashboard: https://www.rampify.dev/clients/e7b1e80d-eb5b-46f6-b40f-5ca8b9bc7204/features/0dfdb576-1605-44e1-a928-0d22f77f989c

### Task
- 687ff0d7-dae9-464c-bd52-1e5259336b89 (frontend, todo): Fix: Add 192x192 and 512x512 PWA icons. Create 192x192 and 512x512 PNG icons with purpose="any" and add to manifest.json.

### Acceptance criteria
- 1d426e50-c293-4d40-b85d-6c63b8d0b3ac (required, automated): All missing PWA icons issues resolved. A re-crawl confirms missing PWA icons are no longer detected on any of the 2 affected URLs.

---

## Spec 8d73abf6-f044-43ed-af6e-7f3f5cac7866: Increase favicon size (minimum 8x8 pixels)

- Type: optimization (seo_scan, favicon_issue), severity high
- Why: Favicons improve brand recognition in browser tabs and may appear in Google Search results. Affects 1 URL.
- How to fix: Add a favicon file (minimum 8x8 pixels, recommended over 48x48) and reference it in the HTML:
  ```html
  <link rel="icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  ```
- Dashboard: https://www.rampify.dev/clients/e7b1e80d-eb5b-46f6-b40f-5ca8b9bc7204/features/8d73abf6-f044-43ed-af6e-7f3f5cac7866

### Task
- 20dec496-ae45-40dd-ac64-3018daf1096d (frontend, todo): Fix: Increase favicon size (minimum 8x8 pixels). Add a favicon file and reference it in the HTML as above.

### Acceptance criteria
- 0ab04dc3-f584-402d-ac57-e38c56d5f54b (required, automated): All favicon issues resolved. A re-crawl confirms the favicon issue is no longer detected on the affected URL.

---

## Plan (both specs in one branch: favicon-pwa-icons)

Source art: website/public/icons/icon.svg (the existing RankMap Pro logo, indigo #4F46E5 gradient).

1. Render PNGs from the SVG: favicon-16x16.png, favicon-32x32.png, favicon-48x48.png, apple-touch-icon.png (180), icons/icon-192.png, icons/icon-512.png.
2. Build favicon.ico (16, 32, 48) at website/public/favicon.ico.
3. Add website/public/manifest.json with the 192 and 512 icons, purpose "any".
4. Wire metadata.icons and metadata.manifest in website/app/layout.tsx.
5. Build the site, open the PR, link the commit to both specs.
