-- Permitir período diário nas metas financeiras
ALTER TABLE public.company_financial_goals DROP CONSTRAINT IF EXISTS valid_period;

ALTER TABLE public.company_financial_goals ADD CONSTRAINT valid_period CHECK (
  period IN ('diario', 'mensal', 'anual')
);