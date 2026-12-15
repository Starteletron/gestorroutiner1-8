ALTER TABLE public.warehouse_order_items
  ADD COLUMN IF NOT EXISTS source_company_id uuid,
  ADD COLUMN IF NOT EXISTS source_company_name text,
  ADD COLUMN IF NOT EXISTS qty_separated numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS qty_expedited numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS qty_invoiced numeric NOT NULL DEFAULT 0;

ALTER TABLE public.warehouse_orders
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'pendente';

ALTER TABLE public.warehouse_separation_items
  ADD COLUMN IF NOT EXISTS order_item_id uuid;

ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS order_item_id uuid;

ALTER TABLE public.warehouse_expeditions
  ADD COLUMN IF NOT EXISTS issuer_company_id uuid;

CREATE INDEX IF NOT EXISTS idx_wh_sep_items_order_item ON public.warehouse_separation_items(order_item_id);
CREATE INDEX IF NOT EXISTS idx_wh_exp_items_order_item ON public.warehouse_expedition_items(order_item_id);
CREATE INDEX IF NOT EXISTS idx_wh_order_items_source_company ON public.warehouse_order_items(source_company_id);

CREATE OR REPLACE FUNCTION public.recalc_warehouse_order_fulfillment(p_order_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_sep numeric;
  v_exp numeric;
  v_inv numeric;
  v_total numeric;
  v_done numeric;
BEGIN
  IF p_order_item_id IS NULL THEN RETURN; END IF;

  SELECT order_id INTO v_order_id FROM public.warehouse_order_items WHERE id = p_order_item_id;
  IF v_order_id IS NULL THEN RETURN; END IF;

  SELECT COALESCE(SUM(si.quantity), 0) INTO v_sep
  FROM public.warehouse_separation_items si
  WHERE si.order_item_id = p_order_item_id;

  SELECT COALESCE(SUM(ei.quantity), 0) INTO v_exp
  FROM public.warehouse_expedition_items ei
  WHERE ei.order_item_id = p_order_item_id;

  SELECT COALESCE(SUM(ei.quantity), 0) INTO v_inv
  FROM public.warehouse_expedition_items ei
  JOIN public.warehouse_expeditions e ON e.id = ei.expedition_id
  WHERE ei.order_item_id = p_order_item_id
    AND (e.numero_nota IS NOT NULL OR e.nota_fiscal_url IS NOT NULL OR e.nota_fiscal_xml_url IS NOT NULL);

  UPDATE public.warehouse_order_items
     SET qty_separated = v_sep, qty_expedited = v_exp, qty_invoiced = v_inv
   WHERE id = p_order_item_id;

  SELECT COALESCE(SUM(quantity), 0), COALESCE(SUM(LEAST(qty_invoiced, quantity)), 0)
    INTO v_total, v_done
    FROM public.warehouse_order_items
   WHERE order_id = v_order_id;

  UPDATE public.warehouse_orders
     SET fulfillment_status = CASE
           WHEN v_total > 0 AND v_done >= v_total THEN 'completo'
           WHEN v_done > 0 THEN 'parcial'
           ELSE 'pendente' END,
         updated_at = now()
   WHERE id = v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.tg_warehouse_fulfillment_items()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.order_item_id IS NOT NULL THEN
    PERFORM public.recalc_warehouse_order_fulfillment(OLD.order_item_id);
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.order_item_id IS NOT NULL THEN
    PERFORM public.recalc_warehouse_order_fulfillment(NEW.order_item_id);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_wh_sep_items_fulfillment ON public.warehouse_separation_items;
CREATE TRIGGER trg_wh_sep_items_fulfillment
AFTER INSERT OR UPDATE OR DELETE ON public.warehouse_separation_items
FOR EACH ROW EXECUTE FUNCTION public.tg_warehouse_fulfillment_items();

DROP TRIGGER IF EXISTS trg_wh_exp_items_fulfillment ON public.warehouse_expedition_items;
CREATE TRIGGER trg_wh_exp_items_fulfillment
AFTER INSERT OR UPDATE OR DELETE ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION public.tg_warehouse_fulfillment_items();

CREATE OR REPLACE FUNCTION public.tg_warehouse_expedition_invoice_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT order_item_id FROM public.warehouse_expedition_items
            WHERE expedition_id = NEW.id AND order_item_id IS NOT NULL LOOP
    PERFORM public.recalc_warehouse_order_fulfillment(r.order_item_id);
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_wh_expedition_invoice ON public.warehouse_expeditions;
CREATE TRIGGER trg_wh_expedition_invoice
AFTER UPDATE OF numero_nota, nota_fiscal_url, nota_fiscal_xml_url ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.tg_warehouse_expedition_invoice_changed();