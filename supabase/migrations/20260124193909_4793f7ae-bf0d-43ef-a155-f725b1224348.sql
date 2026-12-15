-- Create table for additional process information/notes
CREATE TABLE public.process_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  conteudo TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.process_notes ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view process notes"
ON public.process_notes
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create process notes"
ON public.process_notes
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update process notes"
ON public.process_notes
FOR UPDATE
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete process notes"
ON public.process_notes
FOR DELETE
USING (auth.uid() IS NOT NULL);

-- Add trigger for updated_at
CREATE TRIGGER update_process_notes_updated_at
BEFORE UPDATE ON public.process_notes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();