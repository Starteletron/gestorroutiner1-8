CREATE OR REPLACE VIEW public.team_performance_metrics AS
WITH task_completions AS (
  SELECT calendar_events.completed_by AS user_id,
         calendar_events.completed_at,
         calendar_events.was_on_time,
         (EXTRACT(epoch FROM (calendar_events.completed_at - calendar_events.start_date)) / 3600::numeric) AS hours_to_complete,
         'calendar'::text AS source
    FROM calendar_events
   WHERE calendar_events.status = 'concluido'::text AND calendar_events.completed_by IS NOT NULL
  UNION ALL
  SELECT competence_tasks.concluido_por AS user_id,
         competence_tasks.concluido_em AS completed_at,
         competence_tasks.was_on_time,
         (EXTRACT(epoch FROM (competence_tasks.concluido_em - competence_tasks.created_at)) / 3600::numeric) AS hours_to_complete,
         'competence'::text AS source
    FROM competence_tasks
   WHERE competence_tasks.status = 'concluido'::text AND competence_tasks.concluido_por IS NOT NULL
)
SELECT p.id AS user_id,
       p.full_name,
       p.avatar_url,
       p.tenant_id,
       count(tc.*) AS total_completed,
       count(*) FILTER (WHERE tc.was_on_time = true) AS on_time_count,
       round(((count(*) FILTER (WHERE tc.was_on_time = true))::numeric / NULLIF(count(tc.*), 0)::numeric) * 100::numeric, 1) AS on_time_percentage,
       round(avg(tc.hours_to_complete), 1) AS avg_hours_to_complete,
       count(*) FILTER (WHERE tc.completed_at >= date_trunc('month'::text, CURRENT_DATE::timestamp with time zone)) AS completed_this_month,
       count(*) FILTER (WHERE tc.completed_at >= date_trunc('month'::text, CURRENT_DATE::timestamp with time zone) AND tc.was_on_time = true) AS on_time_this_month
  FROM profiles p
  LEFT JOIN task_completions tc ON tc.user_id = p.id
 WHERE p.user_type = 'internal'::user_type
 GROUP BY p.id, p.full_name, p.avatar_url, p.tenant_id;