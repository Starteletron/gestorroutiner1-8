ALTER TABLE public.purchase_items
ADD COLUMN unit text NOT NULL DEFAULT 'un';

COMMENT ON COLUMN public.purchase_items.unit IS 'Purchase item unit such as un, kit, kg, cx, pct, lt, m.';