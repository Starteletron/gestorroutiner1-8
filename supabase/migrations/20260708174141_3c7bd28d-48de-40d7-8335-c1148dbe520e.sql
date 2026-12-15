ALTER TABLE public.product_serial_numbers 
ADD COLUMN IF NOT EXISTS warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_serial_numbers_warehouse ON public.product_serial_numbers(warehouse_id);