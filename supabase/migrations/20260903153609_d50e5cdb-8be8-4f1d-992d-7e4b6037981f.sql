ALTER TABLE public.inbound_invoices
  ADD COLUMN IF NOT EXISTS nsu text,
  ADD COLUMN IF NOT EXISTS operation_type text,
  ADD COLUMN IF NOT EXISTS environment_type text;

UPDATE public.inbound_invoices
SET
  numero = COALESCE(numero, NULLIF(ltrim(substring(access_key from 26 for 9), '0'), '')),
  serie = COALESCE(serie, NULLIF(ltrim(substring(access_key from 23 for 3), '0'), '0')),
  emissao = COALESCE(emissao, NULLIF(payload->>'issuedOn','')::timestamptz, NULLIF(payload->>'creationTime','')::timestamptz),
  nsu = COALESCE(nsu, payload->>'nsu'),
  operation_type = COALESCE(operation_type, payload->>'operationType'),
  environment_type = COALESCE(environment_type, payload->>'environmentType')
WHERE access_key IS NOT NULL;