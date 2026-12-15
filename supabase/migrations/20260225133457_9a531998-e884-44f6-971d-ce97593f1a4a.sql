ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS produtos_destaque_ids uuid[] DEFAULT '{}'::uuid[];