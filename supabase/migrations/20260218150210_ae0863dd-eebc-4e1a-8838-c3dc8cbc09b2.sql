-- Add member_id column to link financial transactions to specific employees
ALTER TABLE public.company_financial_transactions 
ADD COLUMN member_id uuid REFERENCES public.company_members(id) ON DELETE SET NULL;

-- Add index for efficient lookups
CREATE INDEX idx_financial_transactions_member_id ON public.company_financial_transactions(member_id);

-- Add 'adiantamento' as a recognized origin type (no constraint needed, just documentation)
COMMENT ON COLUMN public.company_financial_transactions.member_id IS 'Optional link to company_members for employee-specific transactions like operational advances';