-- Melhora a função de gatilho para garantir que a baixa ocorra em todas as transições para 'expedido' ou 'concluido'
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
    -- Determina os dados base dependendo se o gatilho disparou na tabela pai ou na tabela de itens
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        -- No UPDATE da expedição, só processa se o status mudar para 'concluido' ou 'expedido'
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
        -- No INSERT de um item, verifica se a expedição pai já está em status final
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_numero_nota
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        
        -- Só processa se a expedição já estiver marcada como finalizada
        IF target_status IN ('concluido', 'expedido') THEN
            target_expedition_id := NEW.expedition_id;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    -- Loop pelos itens para garantir que o movimento seja criado/validado
    FOR item IN 
        SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids 
        FROM public.warehouse_expedition_items i 
        WHERE i.expedition_id = target_expedition_id AND i.product_id IS NOT NULL
        AND (TG_TABLE_NAME = 'warehouse_expeditions' OR i.id = NEW.id) -- Se for inserção de item, foca só no novo
    LOOP
        DECLARE
            prod_company_id UUID;
        BEGIN
            -- Busca o company_id real do produto
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            IF prod_company_id IS NULL THEN prod_company_id := target_company_id; END IF;

            -- 1. Insere movimentação de saída se não existir para este item específico
            -- Usamos o Item ID na nota para garantir unicidade mesmo se o mesmo produto estiver em linhas diferentes
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = target_expedition_id AND product_id = item.product_id AND type = 'saida'
                AND (notes LIKE '%Item ID: ' || item.item_id || '%')
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, product_id, type, quantity, reference_id, created_by, notes
                ) VALUES (
                    prod_company_id, item.product_id, 'saida', item.quantity, target_expedition_id, target_created_by,
                    'Saída automática - Expedição NF ' || COALESCE(target_numero_nota, target_expedition_id::text) || ' - Item ID: ' || item.item_id
                );
            END IF;

            -- 2. Atualiza Números de Série para 'vendido'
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
