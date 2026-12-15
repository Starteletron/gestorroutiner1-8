ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS nfce_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfce_token_id text,
  ADD COLUMN IF NOT EXISTS nfce_csc text;