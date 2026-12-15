-- Create a function to access the team performance metrics view
CREATE OR REPLACE FUNCTION public.get_team_performance_metrics()
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  avatar_url TEXT,
  tenant_id UUID,
  total_completed BIGINT,
  on_time_count BIGINT,
  on_time_percentage NUMERIC,
  avg_hours_to_complete NUMERIC,
  completed_this_month BIGINT,
  on_time_this_month BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT * FROM public.team_performance_metrics
  ORDER BY completed_this_month DESC;
$$;