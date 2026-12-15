
-- 1. Update CHECK constraint to allow 'cancelado'
ALTER TABLE public.warehouse_expeditions DROP CONSTRAINT IF EXISTS warehouse_expeditions_status_check;
ALTER TABLE public.warehouse_expeditions
  ADD CONSTRAINT warehouse_expeditions_status_check
  CHECK (status IN ('pendente', 'separando', 'separado', 'expedido', 'concluido', 'cancelado'));

-- 2. Update trigger function to handle reversal on cancel
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_company_id UUID;
BEGIN
  -- Forward: status entering 'expedido'/'concluido' -> debit stock + mark SN vendido
  IF (NEW.status IN ('expedido', 'concluido'))
     AND (TG_OP = 'INSERT' OR OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
    FOR item IN
        SELECT i.id AS item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        target_company_id := COALESCE(item.source_company_id, NEW.company_id);

        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements
            WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
            AND (notes LIKE '%Item ID: ' || item.item_id || '%')
        ) THEN
            INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
            VALUES (target_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.created_by,
                   'Saída automática - Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Item ID: ' || item.item_id);

            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids);
            END IF;
        END IF;
    END LOOP;
  END IF;

  -- Reverse: status leaving 'expedido'/'concluido' to 'cancelado' -> restore stock + SN
  IF TG_OP = 'UPDATE'
     AND NEW.status = 'cancelado'
     AND OLD.status IN ('expedido', 'concluido') THEN
    FOR item IN
        SELECT i.id AS item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        target_company_id := COALESCE(item.source_company_id, NEW.company_id);

        -- Insert compensating 'entrada' movement (only once per item)
        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements
            WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'entrada'
            AND (notes LIKE '%Cancelamento Item ID: ' || item.item_id || '%')
        ) THEN
            INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
            VALUES (target_company_id, item.product_id, 'entrada', item.quantity, NEW.id, NEW.created_by,
                   'Estorno - Cancelamento Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Cancelamento Item ID: ' || item.item_id);

            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers
                SET status = 'disponivel', updated_at = now()
                WHERE id = ANY(item.serial_number_ids);
            END IF;
        END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;
