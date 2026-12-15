ALTER TABLE public.company_financial_transactions
  ADD CONSTRAINT company_financial_transactions_bank_import_unique
  UNIQUE (company_id, bank_statement_import_key);