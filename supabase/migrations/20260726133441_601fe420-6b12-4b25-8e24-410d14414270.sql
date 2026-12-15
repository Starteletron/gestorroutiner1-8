ALTER TABLE public.company_financial_transactions
ADD COLUMN IF NOT EXISTS bank_account_id uuid REFERENCES public.company_bank_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cft_bank_account_id ON public.company_financial_transactions(bank_account_id);