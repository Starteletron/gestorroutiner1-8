ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS revisado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS revisado_em timestamp with time zone,
  ADD COLUMN IF NOT EXISTS revisado_por uuid;

CREATE INDEX IF NOT EXISTS idx_company_financial_transactions_revisado
  ON public.company_financial_transactions (company_id, revisado, data_vencimento);