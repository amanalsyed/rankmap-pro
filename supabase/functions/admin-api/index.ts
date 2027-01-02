import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { logAdminAction, requireSuperAdmin } from '../_shared/admin-auth.ts';
import { escapeCsv } from '../_shared/csv.ts';
import { orContains } from '../_shared/filters.ts';
import { corsHeaders, json, readJsonObject } from '../_shared/http.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

/** PostgREST returns at most this many rows per request by default, whatever limit() says. */
const PAGE_ROWS = 1000;
/** Ids per `in` filter: they travel in the URL, which has a length limit. */
const IDS_PER_QUERY = 150;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

type Row = Record<string, any>;

/** First day of the current month in UTC, matching DATE_TRUNC('month', NOW()) in the database. */
function currentPeriodStart() {
  return `${new Date().toISOString().slice(0, 7)}-01`;
}

function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

/** Throw on a database error instead of carrying on as if the write had happened. */
function check(step: string, { error }: { error: { message: string } | null }) {
  if (error) throw new Error(`${step}: ${error.message}`);
}

/** Read every row, a page at a time. The query must have a stable order. */
async function fetchAll(
  page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: any }>
): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const result = await page(rows.length, rows.length + PAGE_ROWS - 1);
    check('export', result);
    if (!result.data?.length) return rows;
    rows.push(...result.data);
  }
}

async function fetchByIds(
  ids: string[],
  query: (chunk: string[]) => PromiseLike<{ data: Row[] | null; error: any }>
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += IDS_PER_QUERY) {
    const result = await query(ids.slice(i, i + IDS_PER_QUERY));
    check('export', result);
    rows.push(...(result.data ?? []));
  }
  return rows;
}

const INBOX_TABLES: Record<string, string> = { feedback: 'feedback', contact: 'contact_submissions' };
const LIMIT_COLUMNS = [
  'scans_per_month',
  'quick_scans_per_month',
  'deep_scans_per_month',
  'audits_per_month',
  'enrichment_scans_per_month',
  'csv_exports_per_month',
];

const DOWNGRADE = {
  plan: 'free',
  plan_expires_at: null,
  license_key: null,
  license_activated_at: null,
  lifetime_purchased_at: null,
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const ctx = await requireSuperAdmin(req);
    if (ctx instanceof Response) return ctx;

    const body: Row | null = await readJsonObject(req);
    if (!body) return json({ error: 'Invalid JSON body' }, 400);
    const action = String(body.action ?? '');
    const admin = createAdminClient();

    switch (action) {
      case 'insights': {
        const result = await admin.rpc('admin_insights', { p_days: Number(body.days) || 30 });
        check('insights', result);
        return json(result.data);
      }

      // Used by the previous dashboard only. Kept so the website can be rolled back on its own.
      case 'stats': {
        const count = (table: string, column?: string, value?: string) => {
          const query = admin.from(table).select('*', { count: 'exact', head: true });
          return column ? query.eq(column, value!) : query;
        };
        const dayAgo = daysAgoIso(1);

        const results = await Promise.all([
          count('profiles'),
          count('profiles', 'account_status', 'active'),
          count('profiles', 'account_status', 'suspended'),
          count('profiles', 'plan', 'lifetime'),
          count('profiles', 'plan', 'free'),
          count('licenses', 'status', 'active'),
          count('feedback'),
          count('contact_submissions'),
          count('feedback', 'category', 'bug').gte('created_at', dayAgo),
          count('contact_submissions').gte('created_at', dayAgo),
          count('licenses', 'status', 'revoked').gte('updated_at', daysAgoIso(7)),
        ]);
        results.forEach((result) => check('stats', result));
        const [
          totalUsers,
          activeUsers,
          suspendedUsers,
          lifetimeUsers,
          freeUsers,
          activeLicenses,
          feedbackCount,
          contactCount,
          recentBugs,
          recentContacts,
          recentRevoked,
        ] = results.map((result) => result.count ?? 0);

        // Added by migration 20270101000000_security_hardening.sql.
        const aggregates = await admin.rpc('admin_dashboard_aggregates');
        check('stats totals', aggregates);
        const { active_today, usage, signups_by_day, activity_by_day } = aggregates.data as Row;

        const alerts: { level: string; message: string }[] = [];
        if (recentBugs > 0) {
          alerts.push({ level: 'warning', message: `${recentBugs} bug report(s) in the last 24 hours` });
        }
        if (recentContacts > 0) {
          alerts.push({
            level: 'info',
            message: `${recentContacts} website contact message(s) in the last 24 hours`,
          });
        }
        if (suspendedUsers > 0) {
          alerts.push({ level: 'info', message: `${suspendedUsers} suspended account(s)` });
        }
        if (recentRevoked > 0) {
          alerts.push({ level: 'warning', message: `${recentRevoked} license(s) revoked this week` });
        }
        const signupsToday = signups_by_day[signups_by_day.length - 1]?.count ?? 0;
        if (signupsToday > 0) {
          alerts.push({ level: 'info', message: `${signupsToday} new signup(s) today` });
        }

        return json({
          totalUsers,
          activeUsers,
          suspendedUsers,
          lifetimeUsers,
          freeUsers,
          activeLicenses,
          feedbackCount,
          contactCount,
          activeToday: active_today,
          usageThisMonth: usage,
          signupsByDay: signups_by_day,
          activityByDay: activity_by_day,
          alerts,
        });
      }

      case 'list_users': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 25));
        const offset = (page - 1) * limit;
        // The dashboard calls users without an email "Guest 1a2b3c", so that has to be searchable.
        const search = String(body.search ?? '').trim().replace(/^guest\s+/i, '');
        const sort = body.sort === 'active' ? 'last_active_at' : body.sort === 'scans' ? 'scans_used' : 'created_at';

        let query = admin
          .from('admin_users')
          .select('*', { count: 'exact' })
          .order(sort, { ascending: false, nullsFirst: false })
          .order('id')
          .range(offset, offset + limit - 1);

        if (body.plan) query = query.eq('plan', String(body.plan));
        if (body.status) query = query.eq('account_status', String(body.status));
        if (search) {
          // Keys are stored without dashes, but admins paste them from emails with dashes.
          const key = search.replace(/[\s-]/g, '');
          const filters = [orContains(['email'], search)];
          if (/^[0-9a-f-]{4,36}$/i.test(search)) filters.push(`id_text.ilike."${search}%"`);
          if (key.length >= 8 && !search.includes('@')) filters.push(orContains(['license_key'], key));
          query = query.or(filters.join(','));
        }

        const { data, count, error } = await query;
        if (error) return json({ error: error.message }, 400);

        const users = (data ?? []).map(
          ({ id_text: _, scans_used, audits_used, quick_scans_used, deep_scans_used, ...user }) => ({
            ...user,
            usage: { scans_used, audits_used, quick_scans_used, deep_scans_used },
          })
        );
        return json({ users, total: count ?? 0, page, limit });
      }

      case 'get_user': {
        const userId = String(body.user_id ?? '');
        if (!userId) return json({ error: 'user_id required' }, 400);

        const [{ data: profile }, { data: usage }, { data: licenses }, { data: events }] =
          await Promise.all([
            admin.from('profiles').select('*').eq('id', userId).single(),
            admin
              .from('usage_counters')
              .select('*')
              .eq('user_id', userId)
              .order('period_start', { ascending: false })
              .limit(6),
            admin.from('licenses').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
            admin
              .from('activity_events')
              .select('*')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(20),
          ]);

        if (!profile) return json({ error: 'User not found' }, 404);
        return json({ profile, usage: usage ?? [], licenses: licenses ?? [], recent_activity: events ?? [] });
      }

      case 'suspend_user': {
        const userId = String(body.user_id ?? '');
        const reason = String(body.reason ?? 'Suspended by admin').slice(0, 500);
        if (!userId) return json({ error: 'user_id required' }, 400);
        if (userId === ctx.adminId) return json({ error: 'Cannot suspend yourself' }, 400);

        const { error } = await admin
          .from('profiles')
          .update({
            account_status: 'suspended',
            suspended_at: new Date().toISOString(),
            suspended_reason: reason,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);

        if (error) return json({ error: error.message }, 400);
        await logAdminAction(ctx.adminId, 'suspend_user', userId, { reason });
        return json({ success: true });
      }

      case 'restore_user': {
        const userId = String(body.user_id ?? '');
        if (!userId) return json({ error: 'user_id required' }, 400);

        const { error } = await admin
          .from('profiles')
          .update({
            account_status: 'active',
            suspended_at: null,
            deleted_at: null,
            suspended_reason: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);

        if (error) return json({ error: error.message }, 400);

        check('lift sign-in ban', await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' }));
        await logAdminAction(ctx.adminId, 'restore_user', userId, {});
        return json({ success: true });
      }

      case 'delete_user': {
        const userId = String(body.user_id ?? '');
        if (!userId) return json({ error: 'user_id required' }, 400);
        if (userId === ctx.adminId) return json({ error: 'Cannot delete yourself' }, 400);

        const { error } = await admin
          .from('profiles')
          .update({
            account_status: 'deleted',
            deleted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);

        if (error) return json({ error: error.message }, 400);

        check('sign-in ban', await admin.auth.admin.updateUserById(userId, { ban_duration: '876000h' }));
        await logAdminAction(ctx.adminId, 'delete_user', userId, { soft: true });
        return json({ success: true });
      }

      case 'hard_delete_user': {
        const userId = String(body.user_id ?? '');
        if (!userId) return json({ error: 'user_id required' }, 400);
        if (userId === ctx.adminId) return json({ error: 'Cannot delete yourself' }, 400);

        const { error: authErr } = await admin.auth.admin.deleteUser(userId);
        if (authErr) return json({ error: authErr.message }, 400);

        // The profile row is gone, so the id can't go in the foreign-key column.
        await logAdminAction(ctx.adminId, 'hard_delete_user', null, { deleted_user_id: userId });
        return json({ success: true });
      }

      case 'change_plan': {
        const userId = String(body.user_id ?? '');
        const plan = String(body.plan ?? '');
        if (!userId || !['free', 'pro', 'lifetime'].includes(plan)) {
          return json({ error: 'user_id and valid plan required' }, 400);
        }

        const updates: Record<string, unknown> = {
          plan,
          updated_at: new Date().toISOString(),
        };
        if (plan === 'lifetime') {
          updates.plan_expires_at = null;
          updates.lifetime_purchased_at = new Date().toISOString();
        } else if (plan === 'free') {
          updates.plan_expires_at = null;
        }

        const { error } = await admin.from('profiles').update(updates).eq('id', userId);
        if (error) return json({ error: error.message }, 400);
        await logAdminAction(ctx.adminId, 'change_plan', userId, { plan });
        return json({ success: true });
      }

      case 'reset_usage': {
        const userId = String(body.user_id ?? '');
        if (!userId) return json({ error: 'user_id required' }, 400);

        const period = currentPeriodStart();
        const { error } = await admin
          .from('usage_counters')
          .update({
            scans_used: 0,
            quick_scans_used: 0,
            businesses_deep_scanned: 0,
            audits_used: 0,
            enrichment_scans_used: 0,
            csv_exports_used: 0,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId)
          .eq('period_start', period);

        if (error) return json({ error: error.message }, 400);
        await logAdminAction(ctx.adminId, 'reset_usage', userId, { period });
        return json({ success: true });
      }

      case 'list_licenses': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 25));
        const offset = (page - 1) * limit;
        const search = String(body.search ?? '').trim();

        let query = admin
          .from('licenses')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (body.status) query = query.eq('status', String(body.status));
        if (search) {
          const key = search.replace(/[\s-]/g, '');
          query = query.or(
            [orContains(['email'], search), key && orContains(['license_key'], key)]
              .filter(Boolean)
              .join(',')
          );
        }

        const { data, count, error } = await query;
        if (error) return json({ error: error.message }, 400);
        return json({ licenses: data ?? [], total: count ?? 0, page, limit });
      }

      case 'revoke_license': {
        const licenseId = String(body.license_id ?? '');
        if (!licenseId) return json({ error: 'license_id required' }, 400);

        const { data: license, error: fetchErr } = await admin
          .from('licenses')
          .select('*')
          .eq('id', licenseId)
          .single();

        if (fetchErr || !license) return json({ error: 'License not found' }, 404);

        const { error } = await admin
          .from('licenses')
          .update({ status: 'revoked', updated_at: new Date().toISOString() })
          .eq('id', licenseId);

        if (error) return json({ error: error.message }, 400);

        if (license.user_id) {
          check(
            'downgrade user',
            await admin.from('profiles').update(DOWNGRADE).eq('id', license.user_id)
          );
        }

        await logAdminAction(ctx.adminId, 'revoke_license', license.user_id, {
          license_id: licenseId,
          license_key: license.license_key,
        });
        return json({ success: true });
      }

      case 'reassign_license': {
        const licenseId = String(body.license_id ?? '');
        const userId = String(body.user_id ?? '');
        if (!licenseId || !userId) return json({ error: 'license_id and user_id required' }, 400);

        const { data: license, error: fetchErr } = await admin
          .from('licenses')
          .select('*')
          .eq('id', licenseId)
          .single();

        if (fetchErr || !license) return json({ error: 'License not found' }, 404);
        if (license.status !== 'active') return json({ error: 'License is not active' }, 400);

        const { data: target, error: targetErr } = await admin
          .from('profiles')
          .select('id, email, license_key')
          .eq('id', userId)
          .maybeSingle();
        if (targetErr || !target) return json({ error: 'User not found' }, 404);
        if (target.license_key && target.license_key !== license.license_key) {
          return json({ error: 'That user already has a different license' }, 400);
        }

        const now = new Date().toISOString();
        const activatedAt = license.activated_at ?? now;
        check(
          'move license',
          await admin
            .from('licenses')
            .update({ user_id: userId, activated_at: activatedAt })
            .eq('id', licenseId)
        );
        if (license.user_id && license.user_id !== userId) {
          check(
            'downgrade previous user',
            await admin.from('profiles').update(DOWNGRADE).eq('id', license.user_id)
          );
        }
        // The profile keeps its own email: it has to match the address the user signs in with.
        check(
          'upgrade user',
          await admin
            .from('profiles')
            .update({
              plan: 'lifetime',
              license_key: license.license_key,
              license_activated_at: activatedAt,
              lifetime_purchased_at: now,
              plan_expires_at: null,
            })
            .eq('id', userId)
        );

        await logAdminAction(ctx.adminId, 'reassign_license', userId, {
          license_id: licenseId,
          license_key: license.license_key,
          previous_user_id: license.user_id,
        });
        return json({ success: true });
      }

      case 'generate_impersonation_link': {
        const userId = String(body.user_id ?? '');
        if (!userId) return json({ error: 'user_id required' }, 400);
        if (userId === ctx.adminId) return json({ error: 'Cannot impersonate yourself' }, 400);

        // Use the sign-in email, not the profile's copy: if they differ, the link would open
        // (or create) somebody else's account.
        const { data: target } = await admin.auth.admin.getUserById(userId);
        const email = target?.user?.email;
        if (!email) return json({ error: 'User has no email — cannot generate login link' }, 400);

        const { data, error } = await admin.auth.admin.generateLink({
          type: 'magiclink',
          email,
        });

        if (error || !data?.properties?.action_link) {
          return json({ error: error?.message ?? 'Could not generate link' }, 400);
        }

        await logAdminAction(ctx.adminId, 'generate_impersonation_link', userId, {});
        return json({ link: data.properties.action_link, email });
      }

      case 'list_activity': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 50));
        const offset = (page - 1) * limit;
        const userId = body.user_id ? String(body.user_id) : null;
        const eventType = body.event_type ? String(body.event_type) : null;
        const dateFrom = body.date_from ? String(body.date_from) : null;
        const dateTo = body.date_to ? String(body.date_to) : null;

        let query = admin
          .from('activity_events')
          .select('*, profiles(email)', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (userId) query = query.eq('user_id', userId);
        if (eventType) query = query.eq('event_type', eventType);
        if (dateFrom) query = query.gte('created_at', dateFrom);
        if (dateTo && DATE_ONLY.test(dateTo)) {
          // A bare date means "through the end of that day", not midnight at its start.
          const nextDay = new Date(Date.parse(dateTo) + 86_400_000).toISOString();
          query = query.lt('created_at', nextDay);
        } else if (dateTo) {
          query = query.lte('created_at', dateTo);
        }

        const { data, count, error } = await query;
        if (error) return json({ error: error.message }, 400);
        return json({ events: data ?? [], total: count ?? 0, page, limit });
      }

      case 'list_inbox': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 25));
        const offset = (page - 1) * limit;
        const search = String(body.search ?? '').trim();

        let query = admin
          .from('admin_inbox')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .order('id')
          .range(offset, offset + limit - 1);

        if (body.status === 'open') query = query.is('handled_at', null);
        if (body.status === 'done') query = query.not('handled_at', 'is', null);
        if (body.kind) query = query.eq('kind', String(body.kind));
        if (search) query = query.or(orContains(['email', 'name', 'message'], search));

        const [{ data, count, error }, open] = await Promise.all([
          query,
          admin.from('admin_inbox').select('id', { count: 'exact', head: true }).is('handled_at', null),
        ]);
        if (error) return json({ error: error.message }, 400);
        check('open messages', open);
        return json({ items: data ?? [], total: count ?? 0, open: open.count ?? 0, page, limit });
      }

      case 'set_inbox_handled':
      case 'delete_inbox_item': {
        const source = String(body.source ?? '');
        const id = String(body.id ?? '');
        if (!Object.hasOwn(INBOX_TABLES, source) || !id) return json({ error: 'source and id required' }, 400);

        const table = admin.from(INBOX_TABLES[source]);
        const change =
          action === 'delete_inbox_item'
            ? table.delete()
            : table.update({ handled_at: body.handled === false ? null : new Date().toISOString() });
        const { data, error } = await change.eq('id', id).select('id');
        if (error) return json({ error: error.message }, 400);
        if (!data?.length) return json({ error: 'Message not found' }, 404);

        // Ticking messages off is routine; deleting one can't be undone, so it goes in the log.
        if (action === 'delete_inbox_item') {
          await logAdminAction(ctx.adminId, 'delete_message', null, { source, id });
        }
        return json({ success: true });
      }

      case 'get_plans': {
        const { data, error } = await admin.from('plan_limits').select(['plan', ...LIMIT_COLUMNS].join(', '));
        if (error) return json({ error: error.message }, 400);
        return json({ plans: data ?? [] });
      }

      case 'update_plan_limits': {
        const plan = String(body.plan ?? '');
        const wanted = body.limits && typeof body.limits === 'object' ? Object.entries(body.limits as Row) : [];
        // -1 means unlimited.
        const valid = ([column, value]: [string, unknown]) =>
          LIMIT_COLUMNS.includes(column) && Number.isInteger(value) && Number(value) >= -1 && Number(value) <= 1_000_000;
        if (!wanted.length || !wanted.every(valid)) {
          return json({ error: 'Limits must be whole numbers, or -1 for unlimited' }, 400);
        }
        const columns = wanted.map(([column]) => column);

        const { data: before, error: readError } = await admin
          .from('plan_limits')
          .select(columns.join(', '))
          .eq('plan', plan)
          .maybeSingle();
        if (readError) return json({ error: readError.message }, 400);
        if (!before) return json({ error: 'Plan not found' }, 404);

        const after = Object.fromEntries(wanted);
        const { error } = await admin.from('plan_limits').update(after).eq('plan', plan);
        if (error) return json({ error: error.message }, 400);
        await logAdminAction(ctx.adminId, 'update_plan_limits', null, { plan, before, after });
        return json({ success: true });
      }

      case 'list_feedback': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 25));
        const offset = (page - 1) * limit;
        const category = body.category ? String(body.category) : null;

        let query = admin
          .from('feedback')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (category) query = query.eq('category', category);

        const { data, count, error } = await query;
        if (error) return json({ error: error.message }, 400);
        return json({ feedback: data ?? [], total: count ?? 0, page, limit });
      }

      case 'list_contact': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 25));
        const offset = (page - 1) * limit;

        const { data, count, error } = await admin
          .from('contact_submissions')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (error) return json({ error: error.message }, 400);
        return json({ contacts: data ?? [], total: count ?? 0, page, limit });
      }

      case 'list_admin_log': {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(body.limit) || 50));
        const offset = (page - 1) * limit;

        const { data, count, error } = await admin
          .from('admin_audit_log')
          .select('*, admin:profiles!admin_id(email), target:profiles!target_user_id(email)', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (error) return json({ error: error.message }, 400);
        return json({ logs: data ?? [], total: count ?? 0, page, limit });
      }

      case 'export_users_csv': {
        const period = currentPeriodStart();
        const profiles = await fetchAll((from, to) =>
          admin
            .from('profiles')
            .select('id, email, plan, account_status, license_key, created_at')
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to)
        );
        const usageRows = await fetchByIds(
          profiles.map((p) => p.id),
          (ids) =>
            admin
              .from('usage_counters')
              .select('user_id, scans_used, audits_used, quick_scans_used, businesses_deep_scanned')
              .in('user_id', ids)
              .eq('period_start', period)
        );

        const usageMap = new Map(usageRows.map((r) => [r.user_id, r]));
        const headers = [
          'id',
          'email',
          'plan',
          'account_status',
          'license_key',
          'created_at',
          'scans_used',
          'audits_used',
          'quick_scans_used',
          'deep_scans_used',
        ];

        const lines = [headers.join(',')];
        for (const p of profiles) {
          const u = usageMap.get(p.id);
          lines.push(
            [
              p.id,
              p.email,
              p.plan,
              p.account_status,
              p.license_key,
              p.created_at,
              u?.scans_used ?? 0,
              u?.audits_used ?? 0,
              u?.quick_scans_used ?? 0,
              u?.businesses_deep_scanned ?? 0,
            ]
              .map(escapeCsv)
              .join(',')
          );
        }

        return json({ csv: lines.join('\n'), filename: `rankmappro-users-${period}.csv` });
      }

      case 'export_usage_csv': {
        const period = currentPeriodStart();
        const rows = await fetchAll((from, to) =>
          admin
            .from('usage_counters')
            .select(
              'user_id, period_start, scans_used, quick_scans_used, businesses_deep_scanned, audits_used, enrichment_scans_used, csv_exports_used, updated_at'
            )
            .eq('period_start', period)
            .order('scans_used', { ascending: false })
            .order('id')
            .range(from, to)
        );
        const profiles = await fetchByIds(
          rows.map((r) => r.user_id),
          (ids) => admin.from('profiles').select('id, email, plan').in('id', ids)
        );

        const emailMap = new Map(profiles.map((p) => [p.id, p]));

        const headers = [
          'user_id',
          'email',
          'plan',
          'period_start',
          'scans_used',
          'quick_scans_used',
          'deep_scans_used',
          'audits_used',
          'enrichment_scans_used',
          'csv_exports_used',
          'updated_at',
        ];

        const lines = [headers.join(',')];
        for (const r of rows) {
          const p = emailMap.get(r.user_id);
          lines.push(
            [
              r.user_id,
              p?.email ?? '',
              p?.plan ?? '',
              r.period_start,
              r.scans_used,
              r.quick_scans_used,
              r.businesses_deep_scanned,
              r.audits_used,
              r.enrichment_scans_used,
              r.csv_exports_used,
              r.updated_at,
            ]
              .map(escapeCsv)
              .join(',')
          );
        }

        return json({ csv: lines.join('\n'), filename: `rankmappro-usage-${period}.csv` });
      }

      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (err) {
    console.error('[admin-api]', err);
    return json({ error: err instanceof Error ? err.message : 'Internal error' }, 500);
  }
});
