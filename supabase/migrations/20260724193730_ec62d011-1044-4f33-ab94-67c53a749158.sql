ALTER TABLE public.product_kit_items ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE public.product_kit_items ADD COLUMN IF NOT EXISTS component_name text;
ALTER TABLE public.product_kit_items ADD COLUMN IF NOT EXISTS component_sku text;
ALTER TABLE public.product_kit_items ADD COLUMN IF NOT EXISTS component_unit text;