ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS certificate_environment text;

UPDATE public.companies
SET certificate_environment = COALESCE(certificate_environment, spedy_environment)
WHERE certificate_uploaded_at IS NOT NULL;