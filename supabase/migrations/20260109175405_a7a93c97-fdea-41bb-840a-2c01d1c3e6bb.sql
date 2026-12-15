-- Add fiscal fields to products table for invoice/receipt issuance
ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS ncm text,
ADD COLUMN IF NOT EXISTS cfop text,
ADD COLUMN IF NOT EXISTS cest text,
ADD COLUMN IF NOT EXISTS origem integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS cst_icms text,
ADD COLUMN IF NOT EXISTS cst_pis text,
ADD COLUMN IF NOT EXISTS cst_cofins text,
ADD COLUMN IF NOT EXISTS aliquota_icms numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS aliquota_pis numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS aliquota_cofins numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS aliquota_ipi numeric DEFAULT 0;