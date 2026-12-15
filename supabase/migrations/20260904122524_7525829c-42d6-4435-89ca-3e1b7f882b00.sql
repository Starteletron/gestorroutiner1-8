ALTER TABLE public.service_invoice_settings
  ADD COLUMN IF NOT EXISTS simples_nacional_optante boolean NOT NULL DEFAULT false;

UPDATE public.service_invoice_settings s
SET simples_nacional_optante = true
FROM public.companies c
WHERE c.id = s.company_id
  AND lower(coalesce(c.regime_tributario, '')) LIKE '%simples%';