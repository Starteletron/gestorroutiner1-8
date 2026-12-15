-- Allow sale_items to have null product_id for kit sales
ALTER TABLE public.sale_items ALTER COLUMN product_id DROP NOT NULL;