-- Emergency rollback for 20270101000000_security_hardening.sql.
-- Restores the previous behaviour of the counter helper only. It deliberately does NOT restore the
-- old write access to profiles / plan_limits / plan_capabilities: that access let any user give
-- themselves a paid plan or admin rights, and no client code used it.
DROP FUNCTION IF EXISTS public.admin_dashboard_aggregates();
DROP INDEX IF EXISTS public.idx_profiles_license_key;
DROP INDEX IF EXISTS public.idx_profiles_created_at;
DROP INDEX IF EXISTS public.idx_usage_counters_period;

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
  SELECT * INTO v_counter FROM public.usage_counters
  WHERE user_id = v_user_id AND period_start = v_period;
  IF NOT FOUND THEN
    INSERT INTO public.usage_counters (user_id, period_start)
    VALUES (v_user_id, v_period) RETURNING * INTO v_counter;
  END IF;
  RETURN v_counter;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
