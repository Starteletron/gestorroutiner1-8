ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS instagram_access_token TEXT DEFAULT NULL,
ADD COLUMN IF NOT EXISTS instagram_user_id TEXT DEFAULT NULL;