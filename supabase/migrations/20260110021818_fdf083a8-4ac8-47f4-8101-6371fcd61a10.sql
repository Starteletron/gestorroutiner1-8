-- Create table for custom agenda options (titles and subjects)
CREATE TABLE public.agenda_custom_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('titulo', 'assunto')),
  valor TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(tipo, valor)
);

-- Enable RLS
ALTER TABLE public.agenda_custom_options ENABLE ROW LEVEL SECURITY;

-- All internal users can view options
CREATE POLICY "Internal users can view agenda options"
ON public.agenda_custom_options
FOR SELECT
USING (public.is_internal_user(auth.uid()));

-- All internal users can insert options
CREATE POLICY "Internal users can insert agenda options"
ON public.agenda_custom_options
FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

-- Only admins can delete options
CREATE POLICY "Admins can delete agenda options"
ON public.agenda_custom_options
FOR DELETE
USING (public.is_admin(auth.uid()));