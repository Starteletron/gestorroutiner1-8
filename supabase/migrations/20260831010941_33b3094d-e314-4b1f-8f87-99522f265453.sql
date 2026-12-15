ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS observacoes text,
  ADD COLUMN IF NOT EXISTS reserved_quantity integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.adjust_product_reservation(_product_id uuid, _delta integer)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.products
     SET reserved_quantity = GREATEST(0, COALESCE(reserved_quantity, 0) + _delta)
   WHERE id = _product_id;
$$;

REVOKE ALL ON FUNCTION public.adjust_product_reservation(uuid, integer) FROM PUBLIC, anon, authenticated;

-- Reserva ativa somente quando a separação está com status 'separado'
CREATE OR REPLACE FUNCTION public.sync_separation_reservation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  it RECORD;
  old_active boolean;
  new_active boolean;
  sep_status text;
BEGIN
  IF TG_TABLE_NAME = 'warehouse_separations' THEN
    old_active := (TG_OP <> 'INSERT') AND COALESCE(OLD.status, '') = 'separado';
    new_active := (TG_OP <> 'DELETE') AND COALESCE(NEW.status, '') = 'separado';

    IF old_active = new_active THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    FOR it IN
      SELECT product_id, SUM(COALESCE(quantity, 0))::int AS qty
        FROM public.warehouse_separation_items
       WHERE separation_id = COALESCE(NEW.id, OLD.id)
         AND product_id IS NOT NULL
       GROUP BY product_id
    LOOP
      PERFORM public.adjust_product_reservation(it.product_id, CASE WHEN new_active THEN it.qty ELSE -it.qty END);
    END LOOP;

    RETURN COALESCE(NEW, OLD);
  END IF;

  -- warehouse_separation_items
  SELECT status INTO sep_status
    FROM public.warehouse_separations
   WHERE id = COALESCE(NEW.separation_id, OLD.separation_id);

  IF COALESCE(sep_status, '') <> 'separado' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP <> 'INSERT' AND OLD.product_id IS NOT NULL THEN
    PERFORM public.adjust_product_reservation(OLD.product_id, -COALESCE(OLD.quantity, 0));
  END IF;

  IF TG_OP <> 'DELETE' AND NEW.product_id IS NOT NULL THEN
    PERFORM public.adjust_product_reservation(NEW.product_id, COALESCE(NEW.quantity, 0));
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_separation_reservation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_separation_reservation ON public.warehouse_separations;
CREATE TRIGGER trg_sync_separation_reservation
AFTER INSERT OR UPDATE OR DELETE ON public.warehouse_separations
FOR EACH ROW EXECUTE FUNCTION public.sync_separation_reservation();

DROP TRIGGER IF EXISTS trg_sync_separation_item_reservation ON public.warehouse_separation_items;
CREATE TRIGGER trg_sync_separation_item_reservation
AFTER INSERT OR UPDATE OR DELETE ON public.warehouse_separation_items
FOR EACH ROW EXECUTE FUNCTION public.sync_separation_reservation();

-- Backfill: reservas atuais das separações marcadas como separadas
UPDATE public.products p
   SET reserved_quantity = COALESCE(r.qty, 0)
  FROM (
    SELECT i.product_id, SUM(COALESCE(i.quantity, 0))::int AS qty
      FROM public.warehouse_separation_items i
      JOIN public.warehouse_separations s ON s.id = i.separation_id
     WHERE s.status = 'separado' AND i.product_id IS NOT NULL
     GROUP BY i.product_id
  ) r
 WHERE p.id = r.product_id;