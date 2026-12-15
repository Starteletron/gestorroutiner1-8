-- 1. Fix warehouse_expedition_stock_movement trigger function
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_expedition_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_numero_nota TEXT;
BEGIN
    -- This function handles both warehouse_expeditions (UPDATE) and warehouse_expedition_items (INSERT)
    
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- Only process if status changed to 'concluido' or 'expedido'
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_expedition_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_numero_nota := NEW.numero_nota;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        -- Check parent expedition status
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_numero_nota
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        -- Only process if parent is already 'concluido' or 'expedido'
        IF target_status IN ('concluido', 'expedido') THEN
            target_expedition_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Loop logic for items
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids 
        FROM public.warehouse_expedition_items i 
        WHERE i.expedition_id = target_expedition_id AND i.product_id IS NOT NULL
        AND (TG_TABLE_NAME = 'warehouse_expeditions' OR i.id = NEW.id) -- If item insert, only process NEW item
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            -- Get product's company_id
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := target_company_id; END IF;

            -- 1. Insert stock movement (saida) if not exists
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_expedition_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%') -- Unique per item to handle same product multiple times
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_expedition_id, target_created_by,
                    'Saída automática - Expedição NF ' || COALESCE(target_numero_nota, target_expedition_id::text) || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- 2. Update Serial Numbers to 'vendido'
            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers 
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
            END IF;
        END;
    END LOOP;

    RETURN NEW;
END;
$function$;

-- Drop and recreate triggers for expeditions
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_insert ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_update ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_items_stock_insert ON public.warehouse_expedition_items;

CREATE TRIGGER trg_warehouse_expedition_stock_update 
AFTER UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

CREATE TRIGGER trg_warehouse_expedition_items_stock_insert
AFTER INSERT ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

-- 2. Trigger for pdv_deliveries (Site Orders & PDV)
CREATE OR REPLACE FUNCTION public.pdv_delivery_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
    -- Only process when status changes to 'a_caminho' or 'entregue'
    IF (NEW.status IN ('a_caminho', 'entregue')) AND (OLD.status IS NULL OR OLD.status NOT IN ('a_caminho', 'entregue')) THEN
        
        -- Loop items from the sale linked to this delivery
        FOR item IN 
            SELECT si.id as item_id, si.product_id, si.quantity, si.kit_instance_id
            FROM public.sale_items si 
            WHERE si.sale_id = NEW.sale_id AND si.product_id IS NOT NULL
        LOOP
            DECLARE
                prod_company_id UUID;
            BEGIN
                -- Get product's company_id
                SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
                IF prod_company_id IS NULL THEN prod_company_id := NEW.company_id; END IF;

                -- Check if already debited for this delivery item
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (
                        company_id, product_id, type, quantity, reference_id, created_by, notes
                    ) VALUES (
                        prod_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.saida_confirmada_por,
                        'Saída automática - Entrega #' || NEW.id || ' - Item ID: ' || item.item_id
                    );
                END IF;
            END;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_pdv_delivery_stock ON public.pdv_deliveries;
CREATE TRIGGER trg_pdv_delivery_stock
AFTER UPDATE ON public.pdv_deliveries
FOR EACH ROW EXECUTE FUNCTION public.pdv_delivery_stock_movement();

-- 3. Fix warehouse_order_stock_movement to handle correct company_id
CREATE OR REPLACE FUNCTION public.warehouse_order_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
BEGIN
  IF NEW.status = 'entregue' AND (OLD.status IS NULL OR OLD.status <> 'entregue') THEN
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity 
        FROM public.warehouse_order_items i 
        WHERE i.order_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := NEW.company_id; END IF;

            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                VALUES (prod_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.delivered_by,
                       'Saída automática - Pedido ' || COALESCE(NEW.order_number, NEW.id::text) || ' - Item ID: ' || item.item_id);
            END IF;
        END;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;
