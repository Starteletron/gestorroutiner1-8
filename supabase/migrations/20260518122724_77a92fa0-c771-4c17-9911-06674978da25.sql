ALTER TABLE public.company_financial_transactions 
ADD COLUMN IF NOT EXISTS codigo_extrato TEXT,
ADD COLUMN IF NOT EXISTS aguardando_nota_fiscal BOOLEAN DEFAULT false;

-- Create index for codigo_extrato for better search/uniqueness checks if needed later
CREATE INDEX IF NOT EXISTS idx_company_financial_transactions_codigo_extrato ON public.company_financial_transactions(codigo_extrato);