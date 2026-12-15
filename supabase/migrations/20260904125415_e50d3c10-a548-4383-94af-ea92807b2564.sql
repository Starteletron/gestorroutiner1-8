CREATE TABLE public.service_fiscal_scenarios (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  regime TEXT NOT NULL DEFAULT 'lucro_presumido',
  ativo BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  iss JSONB NOT NULL DEFAULT '{}'::jsonb,
  pis_cofins JSONB NOT NULL DEFAULT '{}'::jsonb,
  retencoes JSONB NOT NULL DEFAULT '{}'::jsonb,
  ibs_cbs JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_fiscal_scenarios TO authenticated;
GRANT ALL ON public.service_fiscal_scenarios TO service_role;

ALTER TABLE public.service_fiscal_scenarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios com acesso a empresa gerenciam cenarios de servico"
ON public.service_fiscal_scenarios FOR ALL TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE INDEX idx_service_fiscal_scenarios_company ON public.service_fiscal_scenarios(company_id);

CREATE TRIGGER update_service_fiscal_scenarios_updated_at
BEFORE UPDATE ON public.service_fiscal_scenarios
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.service_catalog
  ADD COLUMN IF NOT EXISTS service_fiscal_scenario_id UUID REFERENCES public.service_fiscal_scenarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tax_overrides JSONB NOT NULL DEFAULT '{}'::jsonb;