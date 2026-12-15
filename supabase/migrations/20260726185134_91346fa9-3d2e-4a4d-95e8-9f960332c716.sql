DROP INDEX IF EXISTS public.idx_company_financial_transactions_codigo_extrato_unique;

CREATE UNIQUE INDEX idx_company_financial_transactions_codigo_extrato_month_unique
ON public.company_financial_transactions (
  company_id,
  date_trunc('month', data_vencimento::timestamp),
  codigo_extrato
)
WHERE codigo_extrato IS NOT NULL AND codigo_extrato <> '' AND data_vencimento IS NOT NULL;