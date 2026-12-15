ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS produtos_visiveis_ids uuid[] DEFAULT NULL;