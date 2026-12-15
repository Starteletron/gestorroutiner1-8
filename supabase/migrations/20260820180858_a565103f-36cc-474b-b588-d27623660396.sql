-- 1. Migration for initial correction
UPDATE public.standalone_serials ss
SET status = 'expedido'
FROM public.warehouse_expedition_items wei
JOIN public.warehouse_expeditions we ON we.id = wei.expedition_id
WHERE ss.id = ANY(wei.serial_number_ids)
  AND (we.status = 'concluido' OR we.baixa_estoque = true)
  AND ss.status = 'disponivel';

-- 2. Trigger function to sync status on expedition update
CREATE OR REPLACE FUNCTION public.sync_expedition_sn_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- If marked as concluded/stock deducted
    IF (NEW.status = 'concluido' OR NEW.baixa_estoque = true) AND 
       (OLD.status IS DISTINCT FROM NEW.status OR OLD.baixa_estoque IS DISTINCT FROM NEW.baixa_estoque) THEN
        
        UPDATE public.standalone_serials
        SET status = 'expedido'
        WHERE id IN (
            SELECT unnest(serial_number_ids)
            FROM public.warehouse_expedition_items
            WHERE expedition_id = NEW.id
        )
        AND status = 'disponivel';
        
    -- If cancelled
    ELSIF NEW.status = 'cancelado' AND OLD.status IS DISTINCT FROM NEW.status THEN
        
        UPDATE public.standalone_serials
        SET status = 'disponivel'
        WHERE id IN (
            SELECT unnest(serial_number_ids)
            FROM public.warehouse_expedition_items
            WHERE expedition_id = NEW.id
        )
        AND status = 'expedido';
        
    END IF;
    
    RETURN NEW;
END;
$$;

-- Drop trigger if exists and recreate
DROP TRIGGER IF EXISTS tr_sync_expedition_sn_status ON public.warehouse_expeditions;
CREATE TRIGGER tr_sync_expedition_sn_status
    AFTER UPDATE ON public.warehouse_expeditions
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_expedition_sn_status();

-- 3. Trigger function to sync status on item update (if expedition is already concluded)
CREATE OR REPLACE FUNCTION public.sync_item_sn_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_expedition_status text;
    v_baixa_estoque boolean;
BEGIN
    SELECT status, baixa_estoque INTO v_expedition_status, v_baixa_estoque
    FROM public.warehouse_expeditions
    WHERE id = NEW.expedition_id;

    IF v_expedition_status = 'concluido' OR v_baixa_estoque = true THEN
        -- Mark newly added SNs as 'expedido'
        IF NEW.serial_number_ids IS NOT NULL THEN
            UPDATE public.standalone_serials
            SET status = 'expedido'
            WHERE id = ANY(NEW.serial_number_ids)
            AND status = 'disponivel';
        END IF;

        -- If updating, release SNs that were removed
        IF TG_OP = 'UPDATE' AND OLD.serial_number_ids IS DISTINCT FROM NEW.serial_number_ids THEN
            UPDATE public.standalone_serials
            SET status = 'disponivel'
            WHERE id = ANY(OLD.serial_number_ids)
            AND NOT (id = ANY(NEW.serial_number_ids))
            AND status = 'expedido';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Drop trigger if exists and recreate
DROP TRIGGER IF EXISTS tr_sync_item_sn_status ON public.warehouse_expedition_items;
CREATE TRIGGER tr_sync_item_sn_status
    AFTER INSERT OR UPDATE ON public.warehouse_expedition_items
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_item_sn_status();

-- 4. Function for manual sync (UI button)
CREATE OR REPLACE FUNCTION public.force_sync_company_sns(p_company_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count integer;
BEGIN
    WITH to_update AS (
        SELECT ss.id
        FROM public.standalone_serials ss
        JOIN public.warehouse_expedition_items wei ON ss.id = ANY(wei.serial_number_ids)
        JOIN public.warehouse_expeditions we ON we.id = wei.expedition_id
        WHERE ss.company_id = p_company_id
          AND (we.status = 'concluido' OR we.baixa_estoque = true)
          AND ss.status = 'disponivel'
    )
    UPDATE public.standalone_serials ss
    SET status = 'expedido'
    FROM to_update
    WHERE ss.id = to_update.id;
    
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.force_sync_company_sns(uuid) TO authenticated;
