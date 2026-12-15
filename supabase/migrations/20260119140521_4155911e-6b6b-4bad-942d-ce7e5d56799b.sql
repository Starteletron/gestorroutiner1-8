-- Add columns for TVI specific data
ALTER TABLE public.fiscal_pendencies
ADD COLUMN numero_nota text,
ADD COLUMN valor_nota numeric;