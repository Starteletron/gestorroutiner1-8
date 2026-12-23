-- Ambiente da nota fiscal: 'production' (valendo) ou 'homologation' (nota de homologação, salva como rascunho)
ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT 'production';

COMMENT ON COLUMN public.fiscal_invoices.environment IS
  'production = nota válida; homologation = nota emitida em ambiente de homologação (rascunho, não enviada ao órgão)';

CREATE INDEX IF NOT EXISTS idx_fiscal_invoices_company_environment
  ON public.fiscal_invoices (company_id, environment);
