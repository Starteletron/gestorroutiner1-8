-- Create table for MEI annual declarations (DASN-SIMEI)
CREATE TABLE public.mei_annual_declarations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  ano_referencia INTEGER NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pendente',
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID,
  observacao TEXT,
  receita_bruta NUMERIC(15,2),
  teve_funcionario BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, ano_referencia)
);

-- Enable RLS
ALTER TABLE public.mei_annual_declarations ENABLE ROW LEVEL SECURITY;

-- Create policies for internal users
CREATE POLICY "Internal users can manage MEI declarations"
  ON public.mei_annual_declarations
  FOR ALL
  USING (public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()));

-- Create policy for clients to view their own company declarations
CREATE POLICY "Clients can view own company MEI declarations"
  ON public.mei_annual_declarations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = mei_annual_declarations.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
    )
  );

-- Add index for faster queries
CREATE INDEX idx_mei_annual_declarations_company_ano ON public.mei_annual_declarations(company_id, ano_referencia);

-- Create trigger for updated_at
CREATE TRIGGER update_mei_annual_declarations_updated_at
  BEFORE UPDATE ON public.mei_annual_declarations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();