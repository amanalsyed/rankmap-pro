# RankMap Pro — Marketing Website

Static marketing site for [rankmappro.com](https://rankmappro.com), deployed on Vercel.

## Pages

- `/` — Homepage (hero, features, pricing, FAQ)
- `/privacy` — Privacy Policy
- `/terms` — Terms of Service

## Local development

```bash
cd website
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy to Vercel

1. Push the repo to GitHub.
2. Import the project at [vercel.com/new](https://vercel.com/new).
3. Set **Root Directory** to `website`.
4. Framework preset: **Next.js** (auto-detected).
5. Add environment variables (Project → Settings → Environment Variables):

   **Gmail (recommended — uses rankmappro@gmail.com):**
   - `GMAIL_USER` = `rankmappro@gmail.com`
   - `GMAIL_APP_PASSWORD` = [Google App Password](https://myaccount.google.com/apppasswords) (16 characters, no spaces)
   - `CONTACT_TO_EMAIL` = `rankmappro@gmail.com`

   To create a Google App Password: enable 2-Step Verification on the Google account, then go to Google Account → Security → App passwords → create one for "Mail".

   **Or Resend (alternative):**
   - `RESEND_API_KEY` — from [resend.com](https://resend.com)
   - `CONTACT_TO_EMAIL` = `rankmappro@gmail.com`

   For local dev, copy `.env.local.example` to `.env.local` and fill in `GMAIL_APP_PASSWORD`.

6. Deploy.
7. Add both `www.rankmappro.com` and `rankmappro.com` in Vercel → Settings → Domains.
   Make `www.rankmappro.com` the primary domain and set `rankmappro.com` to redirect to it (308),
   so every apex address takes exactly one hop. All site links, canonicals and the sitemap use
   `https://www.rankmappro.com` (`SITE.url` in `content/site.ts`), so link to the www address
   everywhere else too (Chrome Web Store listing, social profiles, SEO tools) to skip the redirect.
8. Point DNS to Vercel (A record `76.76.21.21` or CNAME `cname.vercel-dns.com`).

## After launch

- Chrome Web Store URL lives in `content/site.ts` (`CHROME_STORE_URL`).
- Lifetime pricing constants: `LIFETIME_PRICING` in `content/site.ts` and `UpgradePlans.tsx` in the extension.
- Update the Creem product price when launch pricing changes.
- Use `https://www.rankmappro.com/privacy` in Chrome Web Store listing.
- Add `rankmappro.com` as authorized domain in Google Cloud OAuth.
