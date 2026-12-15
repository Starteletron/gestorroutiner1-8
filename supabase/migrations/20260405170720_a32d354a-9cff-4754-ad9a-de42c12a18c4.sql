
ALTER TABLE public.company_investment_movements
ADD COLUMN statement_id uuid REFERENCES public.company_bank_statements(id) ON DELETE SET NULL;

CREATE INDEX idx_investment_movements_statement ON public.company_investment_movements(statement_id) WHERE statement_id IS NOT NULL;
