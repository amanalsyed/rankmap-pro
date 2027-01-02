# RankMap Pro — Admin Panel Setup

The admin dashboard lives at **`/admin`** on the marketing website. Only users with `is_super_admin = true` on their profile can access it.

## 1. Run the database migration

In Supabase → **SQL Editor**, run these in order:

1. `supabase/migrations/20260913_admin_panel.sql`
2. `supabase/migrations/20270103000000_admin_dashboard.sql`

The second one only adds things. Run it before you deploy `admin-api`, and deploy `admin-api` before the website.

## 2. Grant yourself super-admin

Run `SET-SUPER-ADMIN.sql` (edit the email first). Your account must exist in **Authentication → Users** with a password set.

## 3. Deploy Edge Functions

```bash
supabase functions deploy admin-api
supabase functions deploy log-activity
```

Redeploy if you updated license activation:

```bash
supabase functions deploy creem-activate-license
```

## 4. Configure the website

`website/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://ydficltfmssvqbrqpchn.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your anon key>
```

```bash
cd website
npm install
npm run dev
```

Open **http://localhost:3000/admin**

## 5. Production

- Add env vars to Vercel/hosting
- Set `ADMIN_PANEL_URL` in `src/supabase/config.ts` if your domain differs
- `/admin` is `noindex`

---

## Features (complete)

| Area | Capabilities |
|------|----------------|
| **Overview** | New installs, active users, scans and sales against the period before (7, 30 or 90 days), what needs your attention, how many installs scan, come back and pay, top niches, places and versions, all-time totals |
| **Users** | Search (email, guest ID, license key), filter and sort. Each user's usage, licenses and timeline, with change plan, reset usage, suspend, close, restore, delete and sign in as them |
| **Inbox** | Website messages and extension feedback together. Reply by email, mark as done, delete |
| **Licenses** | Search, filter, copy, move to another user, revoke |
| **Activity** | What people do in the extension, with type and date filters |
| **Plans** | Change the monthly limits of each plan |
| **Admin log** | Every change made from the dashboard, and who made it |
| **Everywhere** | Ctrl/⌘ K search, light and dark colors, phone layout, change password, CSV export of users and usage |
| **Extension** | Super-admins see an **Admin** button in the popup |

## Activity logging

The extension sends events via `log-activity` Edge Function:

- sign_in, sign_out
- scan_started, batch_scan_started
- local_scan, deep_scan
- license_activated (also logged server-side on activation)
- feedback_sent

Events appear on the **Activity** page after users interact with the extension.

## Impersonation

Use **Sign in as them** on a user with an email. Open the link in a **private window** to sign in as that user for support. Action is logged in the admin log.
