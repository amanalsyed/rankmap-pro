-- Backend for the redesigned admin dashboard. Only adds things: nothing existing changes meaning,
-- so the previous dashboard keeps working before and after this runs.
-- Everything here is readable by service_role only, i.e. through the admin-api function.

-- ── 1. Inbox: messages can be marked as done ────────────────────────────────────────────────
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS handled_at TIMESTAMPTZ;
ALTER TABLE public.contact_submissions ADD COLUMN IF NOT EXISTS handled_at TIMESTAMPTZ;

CREATE OR REPLACE VIEW public.admin_inbox WITH (security_invoker = true) AS
  SELECT id, 'feedback' AS source, category AS kind, NULL::text AS name, email, NULL::text AS phone,
         message, plan, extension_version, page_url, user_id, created_at, handled_at
  FROM public.feedback
  UNION ALL
  SELECT id, 'contact', 'contact', name, email, phone,
         message, NULL, NULL, NULL, NULL, created_at, handled_at
  FROM public.contact_submissions;

-- ── 2. Users with this month's usage and when they were last seen ───────────────────────────
CREATE INDEX IF NOT EXISTS idx_activity_events_user_created
  ON public.activity_events (user_id, created_at DESC);

CREATE OR REPLACE VIEW public.admin_users WITH (security_invoker = true) AS
  SELECT p.id, p.id::text AS id_text, p.email, p.plan, COALESCE(p.account_status, 'active') AS account_status,
         p.is_super_admin, p.license_key, p.created_at, p.updated_at, p.suspended_at, p.deleted_at,
         p.suspended_reason,
         COALESCE(u.scans_used, 0) AS scans_used,
         COALESCE(u.audits_used, 0) AS audits_used,
         COALESCE(u.quick_scans_used, 0) AS quick_scans_used,
         COALESCE(u.businesses_deep_scanned, 0) AS deep_scans_used,
         (SELECT MAX(e.created_at) FROM public.activity_events e WHERE e.user_id = p.id) AS last_active_at
  FROM public.profiles p
  LEFT JOIN public.usage_counters u
    ON u.user_id = p.id AND u.period_start = DATE_TRUNC('month', NOW())::DATE;

REVOKE ALL ON public.admin_inbox, public.admin_users FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_inbox, public.admin_users TO service_role;

-- ── 3. Everything the overview shows, for the last p_days days and the p_days before them ────
-- Days are UTC. Admin accounts are left out of the user numbers.
CREATE OR REPLACE FUNCTION public.admin_insights(p_days INT DEFAULT 30)
RETURNS JSON AS $$
  WITH n AS (SELECT LEAST(GREATEST(COALESCE(p_days, 30), 1), 365) AS days),
  today AS (SELECT (NOW() AT TIME ZONE 'utc')::date AS d),
  people AS (
    SELECT id, plan, account_status, (created_at AT TIME ZONE 'utc')::date AS d
    FROM public.profiles WHERE is_super_admin IS NOT TRUE
  ),
  events AS (
    SELECT e.user_id, e.event_type, e.metadata, e.created_at, (e.created_at AT TIME ZONE 'utc')::date AS d
    FROM public.activity_events e
    WHERE e.created_at >= (((SELECT d FROM today) - (2 * (SELECT days FROM n) - 1))::timestamp AT TIME ZONE 'utc')
      AND e.user_id IN (SELECT id FROM people)
  ),
  sales AS (
    SELECT (created_at AT TIME ZONE 'utc')::date AS d,
           CASE WHEN jsonb_typeof(metadata->'total') = 'number' THEN (metadata->>'total')::numeric ELSE 0 END AS cents,
           COALESCE(metadata->>'currency', 'USD') AS currency
    FROM public.licenses WHERE status <> 'refunded'
  ),
  -- The dashboard shows one currency: the one most sales are in.
  main_currency AS (SELECT currency FROM sales GROUP BY 1 ORDER BY COUNT(*) DESC, 1 LIMIT 1),
  series AS (
    SELECT g::date AS d,
      (SELECT COUNT(*) FROM people WHERE people.d = g::date) AS installs,
      (SELECT COUNT(DISTINCT user_id) FROM events WHERE events.d = g::date) AS active,
      (SELECT COUNT(*) FROM events WHERE events.d = g::date
        AND event_type IN ('scan_started', 'batch_scan_started', 'local_scan', 'deep_scan')) AS scans,
      (SELECT COALESCE(SUM(cents), 0) FROM sales WHERE sales.d = g::date
        AND currency = (SELECT currency FROM main_currency)) AS revenue
    FROM generate_series((SELECT d FROM today) - (2 * (SELECT days FROM n) - 1), (SELECT d FROM today), INTERVAL '1 day') g
  ),
  cutoff AS (SELECT (SELECT d FROM today) - ((SELECT days FROM n) - 1) AS d),
  recent AS (SELECT * FROM events WHERE d >= (SELECT d FROM cutoff)),
  cohort AS (
    SELECT p.plan,
      EXISTS (SELECT 1 FROM events e WHERE e.user_id = p.id
        AND e.event_type IN ('scan_started', 'batch_scan_started', 'local_scan', 'deep_scan')) AS scanned,
      (SELECT COUNT(DISTINCT e.d) FROM events e WHERE e.user_id = p.id) > 1 AS returned
    FROM people p WHERE p.d >= (SELECT d FROM cutoff)
  )
  SELECT json_build_object(
    'days', (SELECT days FROM n),
    'currency', COALESCE((SELECT currency FROM main_currency), 'USD'),
    'revenue_all_time', (SELECT COALESCE(SUM(cents), 0) FROM sales WHERE currency = (SELECT currency FROM main_currency)),
    'series', (SELECT json_agg(series ORDER BY d) FROM series),
    'active_users', json_build_object(
      'now', (SELECT COUNT(DISTINCT user_id) FROM recent),
      'before', (SELECT COUNT(DISTINCT user_id) FROM events WHERE d < (SELECT d FROM cutoff))),
    'funnel', (SELECT json_build_object(
      'installed', COUNT(*),
      'scanned', COUNT(*) FILTER (WHERE scanned),
      'returned', COUNT(*) FILTER (WHERE returned),
      'paid', COUNT(*) FILTER (WHERE plan = 'lifetime')) FROM cohort),
    'niches', (SELECT COALESCE(json_agg(t), '[]') FROM (
      SELECT LOWER(TRIM(metadata->>'niche')) AS label, COUNT(*) AS count FROM recent
      WHERE event_type IN ('scan_started', 'batch_scan_started') AND TRIM(metadata->>'niche') <> ''
      GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6) t),
    'locations', (SELECT COALESCE(json_agg(t), '[]') FROM (
      SELECT LOWER(TRIM(metadata->>'location')) AS label, COUNT(*) AS count FROM recent
      WHERE event_type = 'scan_started' AND TRIM(metadata->>'location') <> ''
      GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6) t),
    -- Each user counts once, under the version they used last.
    'versions', (SELECT COALESCE(json_agg(t), '[]') FROM (
      SELECT version AS label, COUNT(*) AS count FROM (
        SELECT DISTINCT ON (user_id) metadata->>'extension_version' AS version FROM recent
        WHERE metadata->>'extension_version' <> '' ORDER BY user_id, created_at DESC) v
      GROUP BY 1 ORDER BY 2 DESC, 1 DESC LIMIT 6) t),
    'usage', (SELECT json_build_object(
      'scans', COALESCE(SUM(scans_used), 0), 'quick_scans', COALESCE(SUM(quick_scans_used), 0),
      'deep_scans', COALESCE(SUM(businesses_deep_scanned), 0), 'audits', COALESCE(SUM(audits_used), 0))
      FROM public.usage_counters WHERE period_start = DATE_TRUNC('month', NOW())::DATE),
    'totals', json_build_object(
      'users', (SELECT COUNT(*) FROM people),
      'free', (SELECT COUNT(*) FROM people WHERE plan = 'free'),
      'lifetime', (SELECT COUNT(*) FROM people WHERE plan = 'lifetime'),
      'suspended', (SELECT COUNT(*) FROM people WHERE account_status = 'suspended'),
      'active_licenses', (SELECT COUNT(*) FROM public.licenses WHERE status = 'active')),
    'attention', json_build_object(
      'bugs', (SELECT COUNT(*) FROM public.admin_inbox WHERE handled_at IS NULL AND kind = 'bug'),
      'messages', (SELECT COUNT(*) FROM public.admin_inbox WHERE handled_at IS NULL AND kind <> 'bug'),
      'unused_licenses', (SELECT COUNT(*) FROM public.licenses
        WHERE status = 'active' AND activated_at IS NULL AND created_at < NOW() - INTERVAL '1 day'),
      'unconfirmed_licenses', (SELECT COUNT(*) FROM public.licenses
        WHERE status = 'active' AND metadata->>'creem_activation_pending' = 'true'),
      'at_limit', (SELECT COUNT(*) FROM public.admin_users u JOIN public.plan_limits l ON l.plan = u.plan
        WHERE u.plan = 'free' AND u.account_status = 'active' AND l.scans_per_month > 0
          AND u.scans_used >= l.scans_per_month))
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.admin_insights(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_insights(INT) TO service_role;
