CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
  -- Trigger when status becomes 'expedido' or 'concluido'
  IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i 
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        DECLARE
            target_company_id UUID;
        BEGIN
            -- Use item's source_company_id, fallback to expedition's company_id
            target_company_id := COALESCE(item.source_company_id, NEW.company_id);

            -- Check if movement already exists to prevent duplicates
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                -- Insert stock movement
                INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                VALUES (target_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.created_by,
                       'Saída automática - Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Item ID: ' || item.item_id);
                
                -- Update Serial Numbers if any
                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    UPDATE public.product_serial_numbers
                    SET status = 'vendido', updated_at = now()
                    WHERE id = ANY(item.serial_number_ids);
                END IF;
            END IF;
        END;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;

-- Drop if exists and create trigger
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock ON public.warehouse_expeditions;
CREATE TRIGGER trg_warehouse_expedition_stock
AFTER INSERT OR UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.warehouse_expedition_stock_movement();
