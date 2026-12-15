-- Tabela para anotações do plano estratégico por empresa
CREATE TABLE public.company_strategic_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  titulo VARCHAR(255) NOT NULL DEFAULT 'Plano Estratégico',
  conteudo TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índice para busca por empresa
CREATE INDEX idx_strategic_notes_company ON public.company_strategic_notes(company_id);

-- Apenas uma nota por empresa (pode ser expandido depois)
CREATE UNIQUE INDEX idx_strategic_notes_unique_company ON public.company_strategic_notes(company_id);

-- Enable RLS
ALTER TABLE public.company_strategic_notes ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - apenas usuários internos podem gerenciar
CREATE POLICY "Internal users can view strategic notes"
ON public.company_strategic_notes
FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can insert strategic notes"
ON public.company_strategic_notes
FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update strategic notes"
ON public.company_strategic_notes
FOR UPDATE
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete strategic notes"
ON public.company_strategic_notes
FOR DELETE
USING (public.is_internal_user(auth.uid()));

-- Trigger para updated_at
CREATE TRIGGER update_strategic_notes_updated_at
BEFORE UPDATE ON public.company_strategic_notes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();