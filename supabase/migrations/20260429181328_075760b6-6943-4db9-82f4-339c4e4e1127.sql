ALTER TABLE public.company_store_config 
ADD COLUMN filiais_visiveis_ids UUID[] DEFAULT '{}';

COMMENT ON COLUMN public.company_store_config.filiais_visiveis_ids IS 'IDs das filiais cujos produtos são visíveis no site da matriz';