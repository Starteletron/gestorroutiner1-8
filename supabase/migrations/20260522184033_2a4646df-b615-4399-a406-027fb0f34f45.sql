ALTER TABLE public.company_financial_transactions 
ADD COLUMN IF NOT EXISTS numero_processo_final TEXT;

COMMENT ON COLUMN public.company_financial_transactions.numero_processo_final IS 'Número do processo final para controle de prestação de contas';