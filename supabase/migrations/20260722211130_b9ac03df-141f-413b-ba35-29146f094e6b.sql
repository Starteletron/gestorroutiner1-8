ALTER TABLE public.warehouse_expedition_items 
ADD COLUMN IF NOT EXISTS valor_unitario numeric,
ADD COLUMN IF NOT EXISTS sku text,
ADD COLUMN IF NOT EXISTS ncm text,
ADD COLUMN IF NOT EXISTS cfop text;

ALTER TABLE public.warehouse_expedition_unlinked_items
ADD COLUMN IF NOT EXISTS unit_price numeric,
ADD COLUMN IF NOT EXISTS product_code text,
ADD COLUMN IF NOT EXISTS ncm text,
ADD COLUMN IF NOT EXISTS cfop text;

-- Notificando o Supabase para recarregar o schema cache
NOTIFY pgrst, 'reload schema';