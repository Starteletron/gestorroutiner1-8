
ALTER TABLE public.company_store_config 
  ADD COLUMN IF NOT EXISTS kits_destaque_ids TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS kits_visiveis_ids TEXT[] DEFAULT NULL;
