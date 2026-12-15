-- 1. Melhorar a função de atualização de estoque para ser mais robusta
CREATE OR REPLACE FUNCTION public.update_product_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Entradas de estoque
    IF NEW.type IN ('entrada', 'compra', 'importacao', 'devolucao_emprestimo', 'ajuste', 'transferencia_entrada') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = COALESCE(stock_quantity, 0) + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
      
    -- Saídas de estoque
    ELSIF NEW.type IN ('saida', 'venda', 'emprestimo', 'venda_pdv', 'avaria', 'perda', 'transferencia_saida') 
          OR (NEW.type = 'ajuste' AND NEW.quantity < 0) 
          OR (NEW.type = 'mover' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = COALESCE(stock_quantity, 0) - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
      
    -- Movimentação positiva (ex: mover para outra unidade pode ser positivo na unidade destino)
    ELSIF NEW.type = 'mover' AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = COALESCE(stock_quantity, 0) + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- 2. Criar ou atualizar a função unificada para movimentos de armazém (expedição e separação)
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
    is_expedition BOOLEAN;
    is_separation BOOLEAN;
BEGIN
    is_expedition := TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_expedition_items');
    is_separation := TG_TABLE_NAME IN ('warehouse_separations', 'warehouse_separation_items');

    -- Determina os dados base dependendo da tabela de origem
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        IF (NEW.status IN ('concluido', 'expedido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('concluido', 'expedido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
        IF target_status IN ('concluido', 'expedido') THEN
            target_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        
        target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Loop pelos itens
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids 
        FROM (
            SELECT id, product_id, quantity, serial_number_ids, expedition_id as parent_id FROM public.warehouse_expedition_items
            UNION ALL
            SELECT id, product_id, quantity, serial_number_ids, separation_id as parent_id FROM public.warehouse_separation_items
        ) i 
        WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
        AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := target_company_id; END IF;

            -- Inserir movimentação se não existir
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                    'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- Atualizar SNs para 'vendido'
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

-- 3. Aplicar gatilhos para warehouse_separations (faltantes)
DROP TRIGGER IF EXISTS trg_warehouse_separation_stock_update ON public.warehouse_separations;
CREATE TRIGGER trg_warehouse_separation_stock_update
AFTER UPDATE ON public.warehouse_separations
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

DROP TRIGGER IF EXISTS trg_warehouse_separation_items_stock_insert ON public.warehouse_separation_items;
CREATE TRIGGER trg_warehouse_separation_items_stock_insert
AFTER INSERT ON public.warehouse_separation_items
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

-- 4. Re-vincular gatilhos de warehouse_expeditions para usar a nova função
DROP TRIGGER IF EXISTS trg_warehouse_expedition_stock_update ON public.warehouse_expeditions;
CREATE TRIGGER trg_warehouse_expedition_stock_update
AFTER UPDATE ON public.warehouse_expeditions
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();

DROP TRIGGER IF EXISTS trg_warehouse_expedition_items_stock_insert ON public.warehouse_expedition_items;
CREATE TRIGGER trg_warehouse_expedition_items_stock_insert
AFTER INSERT ON public.warehouse_expedition_items
FOR EACH ROW EXECUTE FUNCTION warehouse_movement_stock_trigger();
