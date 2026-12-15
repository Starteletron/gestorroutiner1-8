ALTER TABLE public.company_financial_transactions 
ADD COLUMN sem_documento_fiscal BOOLEAN DEFAULT false;

COMMENT ON COLUMN public.company_financial_transactions.sem_documento_fiscal IS 'Indica se o lançamento não possui documento que o respalde fiscalmente';