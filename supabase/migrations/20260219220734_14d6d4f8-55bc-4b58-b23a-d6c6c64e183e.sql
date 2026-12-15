
-- Add kit_instance_id to sale_items to track kit sales for cancellation/reassembly
ALTER TABLE public.sale_items ADD COLUMN kit_instance_id UUID REFERENCES public.kit_instances(id);

-- Create index for lookups
CREATE INDEX idx_sale_items_kit_instance ON public.sale_items(kit_instance_id) WHERE kit_instance_id IS NOT NULL;
