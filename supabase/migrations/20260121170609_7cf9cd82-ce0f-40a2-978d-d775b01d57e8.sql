-- Create table for pendency payment plans
CREATE TABLE public.pendency_payment_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  pendency_id UUID NOT NULL REFERENCES public.fiscal_pendencies(id) ON DELETE CASCADE,
  strategy TEXT NOT NULL, -- 'integral', 'parcelamento', 'negociacao'
  target_date DATE NOT NULL,
  monthly_amount NUMERIC,
  total_installments INTEGER,
  priority INTEGER DEFAULT 1, -- 1 = alta, 2 = média, 3 = baixa
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planejado', -- 'planejado', 'em_andamento', 'concluido', 'cancelado'
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(pendency_id)
);

-- Enable RLS
ALTER TABLE public.pendency_payment_plans ENABLE ROW LEVEL SECURITY;

-- Create policies using user_type from profiles
CREATE POLICY "Users can view payment plans for accessible companies"
ON public.pendency_payment_plans
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

CREATE POLICY "Users can create payment plans for accessible companies"
ON public.pendency_payment_plans
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

CREATE POLICY "Users can update payment plans for accessible companies"
ON public.pendency_payment_plans
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

CREATE POLICY "Users can delete payment plans for accessible companies"
ON public.pendency_payment_plans
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = pendency_payment_plans.company_id
    AND cm.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.user_type = 'internal'
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_pendency_payment_plans_updated_at
BEFORE UPDATE ON public.pendency_payment_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();