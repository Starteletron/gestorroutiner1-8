CREATE TABLE public.warehouse_expedition_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expedition_id UUID NOT NULL REFERENCES public.warehouse_expeditions(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    valor NUMERIC NOT NULL DEFAULT 0,
    data_pagamento TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    forma_pagamento TEXT,
    descricao TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.warehouse_expedition_payments TO authenticated;
GRANT ALL ON public.warehouse_expedition_payments TO service_role;

ALTER TABLE public.warehouse_expedition_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view payments of their company"
ON public.warehouse_expedition_payments FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can manage payments of their company"
ON public.warehouse_expedition_payments FOR ALL TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));