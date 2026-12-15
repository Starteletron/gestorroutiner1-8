
CREATE TABLE public.ncm_cron_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.ncm_cron_secrets TO service_role;
ALTER TABLE public.ncm_cron_secrets ENABLE ROW LEVEL SECURITY;
INSERT INTO public.ncm_cron_secrets DEFAULT VALUES;
