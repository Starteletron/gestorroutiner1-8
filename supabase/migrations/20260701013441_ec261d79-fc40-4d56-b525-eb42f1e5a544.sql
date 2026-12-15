ALTER TABLE public.fiscal_settings ADD COLUMN IF NOT EXISTS spedy_api_key_sandbox text;
ALTER TABLE public.fiscal_settings ADD COLUMN IF NOT EXISTS spedy_api_key_production text;
UPDATE public.fiscal_settings SET spedy_api_key_sandbox = spedy_api_key WHERE spedy_api_key_sandbox IS NULL AND (environment IS NULL OR environment = 'sandbox') AND spedy_api_key IS NOT NULL;
UPDATE public.fiscal_settings SET spedy_api_key_production = spedy_api_key WHERE spedy_api_key_production IS NULL AND environment = 'production' AND spedy_api_key IS NOT NULL;