ALTER TABLE public.products
  ADD COLUMN price_bronze numeric DEFAULT 0,
  ADD COLUMN price_prata numeric DEFAULT 0,
  ADD COLUMN price_ouro numeric DEFAULT 0;