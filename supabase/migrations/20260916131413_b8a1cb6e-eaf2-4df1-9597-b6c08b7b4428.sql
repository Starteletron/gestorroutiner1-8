ALTER TABLE public.warehouse_expeditions
ADD COLUMN IF NOT EXISTS termos_autorizacao_urls TEXT[] NOT NULL DEFAULT '{}';

UPDATE public.warehouse_expeditions
SET termos_autorizacao_urls = ARRAY[termo_autorizacao_url]
WHERE termo_autorizacao_url IS NOT NULL
  AND termo_autorizacao_url <> ''
  AND cardinality(termos_autorizacao_urls) = 0;