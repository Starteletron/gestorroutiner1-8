ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS baixa_estoque BOOLEAN DEFAULT FALSE;
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS cliente_nome TEXT;
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS data_venda TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS xml_venda TEXT;

CREATE TABLE IF NOT EXISTS public.warehouse_expedition_unlinked_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expedition_id UUID REFERENCES public.warehouse_expeditions(id) ON DELETE CASCADE,
    product_code TEXT NOT NULL,
    product_description TEXT NOT NULL,
    quantity NUMERIC NOT NULL,
    unit_price NUMERIC NOT NULL,
    total_price NUMERIC NOT NULL,
    ncm TEXT,
    cfop TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

GRANT ALL ON public.warehouse_expedition_unlinked_items TO authenticated;
GRANT ALL ON public.warehouse_expedition_unlinked_items TO service_role;
ALTER TABLE public.warehouse_expedition_unlinked_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage unlinked items for their company expeditions" 
ON public.warehouse_expedition_unlinked_items
FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.warehouse_expeditions e WHERE e.id = expedition_id AND e.company_id IN (SELECT id FROM public.companies)));