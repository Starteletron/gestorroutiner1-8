
-- Expedition table
CREATE TABLE public.warehouse_expeditions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  numero_nota TEXT,
  valor_nota NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendente',
  observacao TEXT,
  termo_autorizacao_url TEXT,
  termo_gerado_url TEXT,
  fotos TEXT[] DEFAULT '{}',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Expedition items
CREATE TABLE public.warehouse_expedition_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  expedition_id UUID NOT NULL REFERENCES public.warehouse_expeditions(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_warehouse_expeditions_company ON public.warehouse_expeditions(company_id);
CREATE INDEX idx_warehouse_expedition_items_expedition ON public.warehouse_expedition_items(expedition_id);

-- RLS
ALTER TABLE public.warehouse_expeditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_expedition_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view expeditions of accessible companies"
ON public.warehouse_expeditions FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can create expeditions for accessible companies"
ON public.warehouse_expeditions FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update expeditions of accessible companies"
ON public.warehouse_expeditions FOR UPDATE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete expeditions of accessible companies"
ON public.warehouse_expeditions FOR DELETE TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can view expedition items"
ON public.warehouse_expedition_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

CREATE POLICY "Users can create expedition items"
ON public.warehouse_expedition_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

CREATE POLICY "Users can update expedition items"
ON public.warehouse_expedition_items FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

CREATE POLICY "Users can delete expedition items"
ON public.warehouse_expedition_items FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND public.can_access_company(auth.uid(), e.company_id)));

-- Updated at trigger
CREATE TRIGGER update_warehouse_expeditions_updated_at
BEFORE UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
