DROP TRIGGER IF EXISTS trg_warehouse_separation_stock_sync ON public.warehouse_separations;
DROP TRIGGER IF EXISTS trg_warehouse_separation_items_stock_sync ON public.warehouse_separation_items;

ALTER TABLE public.warehouse_separations
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS conferente text,
  ADD COLUMN IF NOT EXISTS volumes integer,
  ADD COLUMN IF NOT EXISTS peso_kg numeric,
  ADD COLUMN IF NOT EXISTS transportadora text,
  ADD COLUMN IF NOT EXISTS checklist jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.warehouse_separation_items
  ADD COLUMN IF NOT EXISTS item_photos text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE public.warehouse_expeditions
  ADD COLUMN IF NOT EXISTS nota_fiscal_xml_url text;

UPDATE public.warehouse_separations s
SET attachments = (
  SELECT COALESCE(jsonb_agg(jsonb_build_object('url', u, 'kind', 'mercadoria', 'caption', NULL, 'uploaded_at', s.created_at)), '[]'::jsonb)
  FROM unnest(s.separation_photos) AS u
)
WHERE s.attachments = '[]'::jsonb
  AND s.separation_photos IS NOT NULL
  AND array_length(s.separation_photos, 1) > 0;