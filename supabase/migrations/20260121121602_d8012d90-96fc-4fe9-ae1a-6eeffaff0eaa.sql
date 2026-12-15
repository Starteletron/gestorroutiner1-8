-- Create table for company financial goals
CREATE TABLE public.company_financial_goals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  goal_type text NOT NULL,
  target_value numeric NOT NULL,
  period text NOT NULL DEFAULT 'mensal',
  ano_mes text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Add constraint for valid goal types
ALTER TABLE public.company_financial_goals 
ADD CONSTRAINT valid_goal_type CHECK (
  goal_type IN (
    'margem_bruta',
    'margem_liquida', 
    'faturamento_mensal',
    'faturamento_anual',
    'custo_aquisicao_cliente',
    'ticket_medio',
    'lifetime_value',
    'limite_despesas_fixas',
    'limite_custo_pessoal'
  )
);

-- Add constraint for valid periods
ALTER TABLE public.company_financial_goals 
ADD CONSTRAINT valid_period CHECK (period IN ('mensal', 'anual'));

-- Create unique constraint to prevent duplicate goal types per company
CREATE UNIQUE INDEX idx_unique_active_goal 
ON public.company_financial_goals (company_id, goal_type) 
WHERE is_active = true;

-- Enable RLS
ALTER TABLE public.company_financial_goals ENABLE ROW LEVEL SECURITY;

-- RLS Policies using existing can_access_company function with auth.uid()
CREATE POLICY "Users can view goals for their companies"
ON public.company_financial_goals
FOR SELECT
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert goals for their companies"
ON public.company_financial_goals
FOR INSERT
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update goals for their companies"
ON public.company_financial_goals
FOR UPDATE
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete goals for their companies"
ON public.company_financial_goals
FOR DELETE
USING (public.can_access_company(auth.uid(), company_id));

-- Create trigger for updated_at
CREATE TRIGGER update_company_financial_goals_updated_at
BEFORE UPDATE ON public.company_financial_goals
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();