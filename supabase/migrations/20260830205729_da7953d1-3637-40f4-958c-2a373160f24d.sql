ALTER TABLE public.warehouse_separations ADD COLUMN IF NOT EXISTS warehouse_order_id uuid REFERENCES public.warehouse_orders(id) ON DELETE SET NULL;
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS warehouse_order_id uuid REFERENCES public.warehouse_orders(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_warehouse_separations_order ON public.warehouse_separations(warehouse_order_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_expeditions_order ON public.warehouse_expeditions(warehouse_order_id);