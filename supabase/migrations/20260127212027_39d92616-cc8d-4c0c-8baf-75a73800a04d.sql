-- Create table for 5W2H action plan structure
CREATE TABLE public.company_action_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL DEFAULT 'Plano de Ação',
  what JSONB DEFAULT '[]'::jsonb,
  why JSONB DEFAULT '[]'::jsonb,
  where_apply JSONB DEFAULT '[]'::jsonb,
  when_phases JSONB DEFAULT '[]'::jsonb,
  who JSONB DEFAULT '[]'::jsonb,
  how JSONB DEFAULT '[]'::jsonb,
  how_much JSONB DEFAULT '[]'::jsonb,
  resultado_esperado JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id)
);

-- Enable RLS
ALTER TABLE public.company_action_plans ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Internal users can manage action plans"
ON public.company_action_plans
FOR ALL
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Clients can view their company action plan"
ON public.company_action_plans
FOR SELECT
USING (public.is_company_member(auth.uid(), company_id));

-- Trigger for updated_at
CREATE TRIGGER update_company_action_plans_updated_at
BEFORE UPDATE ON public.company_action_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();