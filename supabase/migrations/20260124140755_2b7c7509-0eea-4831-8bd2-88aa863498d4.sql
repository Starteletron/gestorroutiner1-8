-- Drop the SECURITY DEFINER view and recreate as SECURITY INVOKER (default)
DROP VIEW IF EXISTS public.team_performance_metrics;

CREATE VIEW public.team_performance_metrics AS
WITH task_completions AS (
  SELECT 
    completed_by as user_id,
    completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (completed_at - start_date))/3600 as hours_to_complete,
    'calendar' as source
  FROM public.calendar_events
  WHERE status = 'concluido' AND completed_by IS NOT NULL
  
  UNION ALL
  
  SELECT 
    concluido_por as user_id,
    concluido_em as completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (concluido_em - created_at))/3600 as hours_to_complete,
    'competence' as source
  FROM public.competence_tasks
  WHERE status = 'concluido' AND concluido_por IS NOT NULL
)
SELECT 
  p.id as user_id,
  p.full_name,
  p.avatar_url,
  p.tenant_id,
  COUNT(tc.*) as total_completed,
  COUNT(*) FILTER (WHERE tc.was_on_time = true) as on_time_count,
  ROUND(
    (COUNT(*) FILTER (WHERE tc.was_on_time = true)::DECIMAL / NULLIF(COUNT(tc.*), 0) * 100), 
    1
  ) as on_time_percentage,
  ROUND(AVG(tc.hours_to_complete)::DECIMAL, 1) as avg_hours_to_complete,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE)) as completed_this_month,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE) AND tc.was_on_time = true) as on_time_this_month
FROM public.profiles p
LEFT JOIN task_completions tc ON tc.user_id = p.id
WHERE p.user_type = 'internal' AND p.tenant_id IS NULL
GROUP BY p.id, p.full_name, p.avatar_url, p.tenant_id;