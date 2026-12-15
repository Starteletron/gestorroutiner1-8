ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS nota_fiscal_url TEXT;
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS nota_fiscal_numero TEXT;