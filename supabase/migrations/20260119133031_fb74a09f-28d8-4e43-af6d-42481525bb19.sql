-- Create fiscal pendencies table
CREATE TABLE public.fiscal_pendencies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  orgao TEXT NOT NULL,
  competencia TEXT NOT NULL,
  tributo TEXT NOT NULL,
  valor NUMERIC(15, 2) NOT NULL DEFAULT 0,
  situacao TEXT NOT NULL DEFAULT 'em_aberto',
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Enable RLS
ALTER TABLE public.fiscal_pendencies ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Internal users can manage fiscal pendencies"
ON public.fiscal_pendencies
FOR ALL
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Clients can view their company fiscal pendencies"
ON public.fiscal_pendencies
FOR SELECT
USING (public.is_company_member(auth.uid(), company_id));

-- Create index for better query performance
CREATE INDEX idx_fiscal_pendencies_company ON public.fiscal_pendencies(company_id);
CREATE INDEX idx_fiscal_pendencies_orgao ON public.fiscal_pendencies(orgao);

-- Trigger for updated_at
CREATE TRIGGER update_fiscal_pendencies_updated_at
BEFORE UPDATE ON public.fiscal_pendencies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();