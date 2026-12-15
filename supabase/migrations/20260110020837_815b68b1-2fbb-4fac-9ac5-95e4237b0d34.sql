-- Add subject column to calendar_events table
ALTER TABLE public.calendar_events 
ADD COLUMN subject TEXT DEFAULT 'geral';

-- Create index for better filtering
CREATE INDEX idx_calendar_events_subject ON public.calendar_events(subject);