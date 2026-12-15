-- Remove the valor column and rename to protocolo
ALTER TABLE public.companies 
DROP COLUMN IF EXISTS ultima_dief_valor;

ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS ultima_dief_protocolo TEXT DEFAULT NULL;

COMMENT ON COLUMN public.companies.ultima_dief_protocolo IS 'Número do protocolo da última DIEF informada manualmente';