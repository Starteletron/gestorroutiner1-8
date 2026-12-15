ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS hora_lancamento time without time zone NULL;