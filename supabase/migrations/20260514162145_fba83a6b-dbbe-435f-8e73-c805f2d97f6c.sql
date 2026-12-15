-- 1. Reforçar o gatilho
CREATE OR REPLACE FUNCTION public.warehouse_movement_stock_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    should_process BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_id := NEW.id;
        target_status := NEW.status;
        target_company_id := NEW.company_id;
        target_created_by := NEW.created_by;
        target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
        IF (NEW.status IN ('concluido', 'expedido')) THEN
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_id := NEW.id;
        target_status := NEW.status;
        target_company_id := NEW.company_id;
        target_created_by := NEW.created_by;
        target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
        IF (NEW.status = 'expedido') THEN
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        target_id := NEW.expedition_id;
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        IF target_status IN ('concluido', 'expedido') THEN should_process := TRUE; END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        target_id := NEW.separation_id;
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        IF target_status = 'expedido' THEN should_process := TRUE; END IF;
    END IF;

    IF should_process THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
            ) i 
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF final_company_id IS NULL THEN
                    SELECT company_id INTO final_company_id FROM public.products WHERE id = item.product_id;
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements WHERE reference_id = target_id AND product_id = item.product_id AND type = 'saida' AND notes LIKE '%' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by, 'Saída automática - ' || target_ref_name || ' - Item: ' || item.item_id);
                END IF;

                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    UPDATE public.product_serial_numbers SET status = 'vendido', updated_at = now() WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                END IF;
            END;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;

-- 2. Correção MANUAL FORÇADA das movimentações de hoje que sumiram
INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
SELECT 
    COALESCE(i.source_company_id, s.company_id),
    i.product_id,
    'saida',
    i.quantity,
    s.id,
    s.created_by,
    'Correção Retroativa - Saída automática - Separação ' || COALESCE(s.title, s.id::text) || ' - Item: ' || i.id
FROM public.warehouse_separations s
JOIN public.warehouse_separation_items i ON s.id = i.separation_id
WHERE s.status = 'expedido' 
  AND s.updated_at >= CURRENT_DATE
  AND s.id NOT IN (SELECT reference_id FROM public.stock_movements WHERE reference_id IS NOT NULL);
