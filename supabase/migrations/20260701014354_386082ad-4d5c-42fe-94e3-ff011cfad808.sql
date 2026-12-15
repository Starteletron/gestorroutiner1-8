
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cst_ibs text,
  ADD COLUMN IF NOT EXISTS aliquota_ibs numeric,
  ADD COLUMN IF NOT EXISTS cst_cbs text,
  ADD COLUMN IF NOT EXISTS aliquota_cbs numeric,
  ADD COLUMN IF NOT EXISTS codigo_beneficio_fiscal text,
  ADD COLUMN IF NOT EXISTS gtin text,
  ADD COLUMN IF NOT EXISTS peso_liquido numeric,
  ADD COLUMN IF NOT EXISTS peso_bruto numeric;
