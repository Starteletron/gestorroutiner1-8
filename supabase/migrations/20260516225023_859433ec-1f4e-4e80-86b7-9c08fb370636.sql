-- Add source_company_id to warehouse_expedition_items
ALTER TABLE public.warehouse_expedition_items 
ADD COLUMN IF NOT EXISTS source_company_id UUID REFERENCES public.companies(id);

-- Ensure index for performance
CREATE INDEX IF NOT EXISTS idx_warehouse_expedition_items_source_company ON public.warehouse_expedition_items(source_company_id);

-- Update existing items with the company_id from the expedition if possible
UPDATE public.warehouse_expedition_items wei
SET source_company_id = we.company_id
FROM public.warehouse_expeditions we
WHERE wei.expedition_id = we.id AND wei.source_company_id IS NULL;
