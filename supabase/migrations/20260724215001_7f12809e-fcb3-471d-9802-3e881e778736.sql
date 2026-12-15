ALTER TABLE public.products ADD COLUMN IF NOT EXISTS nome_fiscal text;
UPDATE public.products SET nome_fiscal = name WHERE nome_fiscal IS NULL OR btrim(nome_fiscal) = '';