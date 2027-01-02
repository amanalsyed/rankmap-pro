-- Security hardening and quota race fixes.
--
-- NOT YET APPLIED TO PRODUCTION. Review, back up, then run once. Every statement is safe to re-run.
--
-- Supabase grants ALL on public tables to anon/authenticated by default, so a table without RLS,
-- or an UPDATE policy without column limits, is writable by anyone holding the public anon key.
-- Rollback: supabase/rollback/20270101000000_security_hardening.down.sql

-- ── 1. Profiles: users must never write their own row ────────────────────────────────────────
-- The old UPDATE policies only checked row ownership, so any signed-in user could set
-- plan = 'lifetime' or is_super_admin = true on themselves. The extension never updates this
-- table; only edge functions (service role) do.
DROP POLICY IF EXISTS "Users can update own email only" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.profiles FROM anon, authenticated;

-- ── 2. Plan tables: readable by all, writable only by the service role ───────────────────────
ALTER TABLE public.plan_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_capabilities ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.plan_limits FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.plan_capabilities FROM anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read plan limits" ON public.plan_limits;
CREATE POLICY "Anyone can read plan limits" ON public.plan_limits FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read plan capabilities" ON public.plan_capabilities;
CREATE POLICY "Anyone can read plan capabilities" ON public.plan_capabilities FOR SELECT USING (true);

-- ── 3. Defence in depth: no direct writes to any other server-owned table ────────────────────
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.licenses FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.usage_counters FROM anon, authenticated;
REVOKE ALL ON public.activity_events FROM anon, authenticated;
REVOKE ALL ON public.admin_audit_log FROM anon, authenticated;
REVOKE ALL ON public.contact_submissions FROM anon, authenticated;
REVOKE ALL ON public.feedback FROM anon, authenticated;

-- ── 4. Anonymous sign-in: profiles without an email ──────────────────────────────────────────
-- Previously only in the ad hoc FIX-SIMPLE.sql, so a fresh install rejected anonymous users.
ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, plan)
  VALUES (NEW.id, NEW.email, 'free')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ── 5. Quotas: close the check-then-increment race ───────────────────────────────────────────
-- Every consume_*_quota function reads its counter through this helper. Returning the row locked
-- FOR UPDATE serialises calls by the same user, so parallel requests can't pass the limit, and
-- ON CONFLICT stops the first two calls of a month from failing with a unique violation.
CREATE OR REPLACE FUNCTION public.get_or_create_usage_counter()
RETURNS public.usage_counters AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_period DATE := DATE_TRUNC('month', NOW())::DATE;
  v_counter public.usage_counters;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.usage_counters (user_id, period_start)
  VALUES (v_user_id, v_period)
  ON CONFLICT (user_id, period_start) DO NOTHING;

  SELECT * INTO v_counter
  FROM public.usage_counters
  WHERE user_id = v_user_id AND period_start = v_period
  FOR UPDATE;

  RETURN v_counter;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ── 6. Pin search_path on all SECURITY DEFINER functions ─────────────────────────────────────
DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
      AND pg_has_role(p.proowner, 'USAGE') -- skip functions we may not change, such as an extension's
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions, pg_temp', f.signature);
  END LOOP;
END $$;

-- ── 7. Admin dashboard totals computed in the database ───────────────────────────────────────
-- The admin API used to fetch raw rows and count them, which PostgREST silently caps (1000 rows by
-- default), so charts and usage totals were wrong once the product grew past that.
CREATE OR REPLACE FUNCTION public.admin_dashboard_aggregates()
RETURNS JSON AS $$
  WITH days AS (
    SELECT generate_series(
      (NOW() AT TIME ZONE 'utc')::date - 29, (NOW() AT TIME ZONE 'utc')::date, INTERVAL '1 day'
    )::date AS d
  ),
  since AS (
    SELECT (((NOW() AT TIME ZONE 'utc')::date - 29)::timestamp AT TIME ZONE 'utc') AS ts
  ),
  signups AS (
    SELECT (created_at AT TIME ZONE 'utc')::date AS d, COUNT(*) AS n
    FROM public.profiles WHERE created_at >= (SELECT ts FROM since) GROUP BY 1
  ),
  activity AS (
    SELECT (created_at AT TIME ZONE 'utc')::date AS d, COUNT(*) AS n
    FROM public.activity_events WHERE created_at >= (SELECT ts FROM since) GROUP BY 1
  )
  SELECT json_build_object(
    'active_today', (
      SELECT COUNT(DISTINCT user_id) FROM public.activity_events
      WHERE created_at >= ((NOW() AT TIME ZONE 'utc')::date::timestamp AT TIME ZONE 'utc')
    ),
    'usage', (
      SELECT json_build_object(
        'scans', COALESCE(SUM(scans_used), 0),
        'audits', COALESCE(SUM(audits_used), 0),
        'quick_scans', COALESCE(SUM(quick_scans_used), 0),
        'deep_scans', COALESCE(SUM(businesses_deep_scanned), 0)
      ) FROM public.usage_counters WHERE period_start = DATE_TRUNC('month', NOW())::DATE
    ),
    'signups_by_day', (
      SELECT json_agg(json_build_object('date', days.d, 'count', COALESCE(signups.n, 0)) ORDER BY days.d)
      FROM days LEFT JOIN signups USING (d)
    ),
    'activity_by_day', (
      SELECT json_agg(json_build_object('date', days.d, 'count', COALESCE(activity.n, 0)) ORDER BY days.d)
      FROM days LEFT JOIN activity USING (d)
    )
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.admin_dashboard_aggregates() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_aggregates() TO service_role;

-- ── 8. Indexes for lookups that otherwise scan the whole table ───────────────────────────────
CREATE INDEX IF NOT EXISTS idx_profiles_license_key ON public.profiles (license_key);
CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON public.profiles (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_counters_period ON public.usage_counters (period_start);
