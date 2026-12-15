ALTER TABLE public.fiscal_pendencies
ADD COLUMN IF NOT EXISTS data_vencimento date;

COMMENT ON COLUMN public.fiscal_pendencies.data_vencimento IS 'Data real de vencimento da pendência fiscal manual, incluindo TVI.';