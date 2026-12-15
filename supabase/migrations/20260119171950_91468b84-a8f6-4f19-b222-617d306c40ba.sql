-- Add column to indicate if debt can be installmented or must be paid in full
ALTER TABLE public.fiscal_pendencies 
ADD COLUMN pode_parcelar BOOLEAN DEFAULT true;

-- Add comment for documentation
COMMENT ON COLUMN public.fiscal_pendencies.pode_parcelar IS 'Indica se o débito pode ser parcelado (true) ou deve ser pago integralmente (false)';