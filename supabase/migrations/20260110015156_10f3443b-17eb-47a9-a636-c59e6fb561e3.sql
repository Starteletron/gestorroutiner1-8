-- Create calendar_events table for internal agenda
CREATE TABLE public.calendar_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL DEFAULT 'tarefa',
  start_date TIMESTAMP WITH TIME ZONE NOT NULL,
  end_date TIMESTAMP WITH TIME ZONE,
  all_day BOOLEAN DEFAULT false,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  assigned_to UUID,
  created_by UUID NOT NULL,
  priority TEXT DEFAULT 'media',
  status TEXT DEFAULT 'pendente',
  reminder_minutes INTEGER DEFAULT 30,
  color TEXT DEFAULT '#3b82f6',
  recurrence TEXT,
  departamento department_type,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

-- Admins can manage all events
CREATE POLICY "Admins can manage calendar_events"
ON public.calendar_events
FOR ALL
USING (is_admin(auth.uid()));

-- Internal users can view all events
CREATE POLICY "Internal users can view calendar_events"
ON public.calendar_events
FOR SELECT
USING (is_internal_user(auth.uid()));

-- Internal users can manage their own events
CREATE POLICY "Internal users can manage own calendar_events"
ON public.calendar_events
FOR ALL
USING (is_internal_user(auth.uid()) AND (created_by = auth.uid() OR assigned_to = auth.uid()));

-- Internal users can insert events
CREATE POLICY "Internal users can insert calendar_events"
ON public.calendar_events
FOR INSERT
WITH CHECK (is_internal_user(auth.uid()));

-- Create trigger for updated_at
CREATE TRIGGER update_calendar_events_updated_at
BEFORE UPDATE ON public.calendar_events
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create index for performance
CREATE INDEX idx_calendar_events_start_date ON public.calendar_events(start_date);
CREATE INDEX idx_calendar_events_assigned_to ON public.calendar_events(assigned_to);
CREATE INDEX idx_calendar_events_company_id ON public.calendar_events(company_id);