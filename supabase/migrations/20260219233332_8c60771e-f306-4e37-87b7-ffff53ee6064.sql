
-- Create warehouses table
CREATE TABLE public.warehouses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  endereco TEXT,
  observacao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view warehouses of their companies"
ON public.warehouses FOR SELECT
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert warehouses for their companies"
ON public.warehouses FOR INSERT
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update warehouses of their companies"
ON public.warehouses FOR UPDATE
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete warehouses of their companies"
ON public.warehouses FOR DELETE
USING (public.can_access_company(auth.uid(), company_id));

-- Add warehouse_id to products
ALTER TABLE public.products ADD COLUMN warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL;

-- Updated_at trigger
CREATE TRIGGER update_warehouses_updated_at
BEFORE UPDATE ON public.warehouses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
