-- 1. Remover gatilhos antigos e conflitantes
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_update ON public.warehouse_expeditions;
DROP TRIGGER IF EXISTS trg_warehouse_expedition_items_stock_insert ON public.warehouse_expedition_items;
DROP TRIGGER IF EXISTS trg_warehouse_separation_stock_update ON public.warehouse_separations;
DROP TRIGGER IF EXISTS trg_warehouse_separation_items_stock_insert ON public.warehouse_separation_items;

-- 2. Criar função única e definitiva para movimentação de estoque de armazém
CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()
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
    -- Identifica a origem (Expedição ou Separação) e decide se deve processar
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- Só processa se o status mudar para 'expedido' ou 'concluido' vindo de outro status
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        -- Só processa se o status mudar para 'expedido' (incorporado não baixa estoque aqui para evitar duplo débito)
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        -- Processa se o pai já estiver em um status final (para novos itens inseridos após a expedição)
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        IF target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        -- Processa se a separação já estiver expedida
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
            target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
            should_process := TRUE;
        END IF;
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
            -- Restrição importante: se for disparado por item, processa apenas esse item
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                -- Define a empresa de origem (prioriza o item, depois o registro pai)
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                
                -- Verificação de duplicidade RIGOROSA usando o padrão 'Item ID: uuid'
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                    AND product_id = item.product_id 
                    AND type = 'saida' 
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    -- Insere a movimentação de estoque (Saída)
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (
                        final_company_id, 
                        item.product_id, 
                        'saida', 
                        item.quantity, 
                        target_id, 
                        target_created_by, 
                        'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                    );
                    
                    -- Atualiza Números de Série para 'vendido' se existirem
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- 4. Re-criar gatilhos únicos para cada tabela
CREATE TRIGGER trg_warehouse_expedition_stock_sync
AFTER INSERT OR UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

CREATE TRIGGER trg_warehouse_expedition_items_stock_sync
AFTER INSERT ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

CREATE TRIGGER trg_warehouse_separation_stock_sync
AFTER INSERT OR UPDATE ON public.warehouse_separations
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();

CREATE TRIGGER trg_warehouse_separation_items_stock_sync
AFTER INSERT ON public.warehouse_separation_items
FOR EACH ROW EXECUTE FUNCTION handle_warehouse_stock_movement_v3();
