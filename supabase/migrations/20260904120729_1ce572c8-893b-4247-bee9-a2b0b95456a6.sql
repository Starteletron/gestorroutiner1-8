ALTER TABLE public.service_invoice_settings
  ADD COLUMN IF NOT EXISTS default_national_taxation_code text;

UPDATE public.service_invoice_settings
SET default_national_taxation_code = default_city_service_code,
    default_city_service_code = NULL
WHERE default_national_taxation_code IS NULL
  AND default_city_service_code ~ '^[0-9]{6}$';

UPDATE public.service_catalog
SET national_taxation_code = city_service_code,
    city_service_code = NULL
WHERE national_taxation_code IS NULL
  AND city_service_code ~ '^[0-9]{6}$';