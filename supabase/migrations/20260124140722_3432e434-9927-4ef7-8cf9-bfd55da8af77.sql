-- Add completion tracking fields to calendar_events
ALTER TABLE public.calendar_events 
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS completed_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS was_on_time BOOLEAN;

-- Create a function to calculate if task was completed on time
CREATE OR REPLACE FUNCTION public.check_task_on_time()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only run when status changes to 'concluido'
  IF NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido') THEN
    NEW.completed_at = now();
    NEW.completed_by = auth.uid();
    -- Check if completed before or on the end_date
    IF NEW.end_date IS NOT NULL THEN
      NEW.was_on_time = (now() <= NEW.end_date);
    ELSE
      NEW.was_on_time = TRUE;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger for calendar_events
DROP TRIGGER IF EXISTS calendar_events_completion_trigger ON public.calendar_events;
CREATE TRIGGER calendar_events_completion_trigger
BEFORE UPDATE ON public.calendar_events
FOR EACH ROW
EXECUTE FUNCTION public.check_task_on_time();

-- Create similar trigger for competence_tasks (already has concluido_em and concluido_por)
ALTER TABLE public.competence_tasks
ADD COLUMN IF NOT EXISTS was_on_time BOOLEAN;

CREATE OR REPLACE FUNCTION public.check_competence_task_on_time()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido') THEN
    NEW.concluido_em = now();
    NEW.concluido_por = auth.uid();
    IF NEW.prazo IS NOT NULL THEN
      NEW.was_on_time = (CURRENT_DATE <= NEW.prazo);
    ELSE
      NEW.was_on_time = TRUE;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS competence_tasks_completion_trigger ON public.competence_tasks;
CREATE TRIGGER competence_tasks_completion_trigger
BEFORE UPDATE ON public.competence_tasks
FOR EACH ROW
EXECUTE FUNCTION public.check_competence_task_on_time();

-- Create a view for team performance metrics
CREATE OR REPLACE VIEW public.team_performance_metrics AS
WITH task_completions AS (
  -- From calendar_events
  SELECT 
    completed_by as user_id,
    completed_at,
    was_on_time,
    EXTRACT(EPOCH FROM (completed_at - start_date))/3600 as hours_to_complete,
    'calendar' as source
  FROM public.calendar_events
  WHERE status = 'concluido' AND completed_by IS NOT NULL
  
  UNION ALL
  
  -- From competence_tasks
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
  COUNT(*) as total_completed,
  COUNT(*) FILTER (WHERE tc.was_on_time = true) as on_time_count,
  ROUND(
    (COUNT(*) FILTER (WHERE tc.was_on_time = true)::DECIMAL / NULLIF(COUNT(*), 0) * 100), 
    1
  ) as on_time_percentage,
  ROUND(AVG(tc.hours_to_complete)::DECIMAL, 1) as avg_hours_to_complete,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE)) as completed_this_month,
  COUNT(*) FILTER (WHERE tc.completed_at >= date_trunc('month', CURRENT_DATE) AND tc.was_on_time = true) as on_time_this_month
FROM public.profiles p
LEFT JOIN task_completions tc ON tc.user_id = p.id
WHERE p.user_type = 'internal' AND p.tenant_id IS NULL
GROUP BY p.id, p.full_name, p.avatar_url, p.tenant_id;