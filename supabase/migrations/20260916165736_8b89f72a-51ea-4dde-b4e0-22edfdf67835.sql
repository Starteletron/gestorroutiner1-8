ALTER TABLE public.company_financial_transactions
  ADD COLUMN IF NOT EXISTS bank_statement_import_key text;

CREATE UNIQUE INDEX IF NOT EXISTS company_financial_transactions_bank_import_uidx
  ON public.company_financial_transactions (company_id, bank_statement_import_key)
  WHERE bank_statement_import_key IS NOT NULL AND bank_statement_import_key <> '';

CREATE INDEX IF NOT EXISTS company_financial_transactions_bank_import_lookup_idx
  ON public.company_financial_transactions (company_id, origem, competencia)
  WHERE bank_statement_import_key IS NOT NULL;