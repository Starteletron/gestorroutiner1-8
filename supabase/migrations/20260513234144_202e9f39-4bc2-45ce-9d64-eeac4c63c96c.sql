CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    prod_company_id UUID;
BEGIN
    -- Só processa se o status mudar para 'concluido' ou for inserido como 'concluido'
    IF (TG_OP = 'INSERT' AND NEW.status = 'concluido') OR 
       (TG_OP = 'UPDATE' AND NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status != 'concluido')) THEN
        
        -- Loop pelos itens para garantir que o movimento seja criado para cada um
        FOR item IN 
            SELECT i.product_id, i.quantity 
            FROM public.warehouse_expedition_items i 
            WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
        LOOP
            -- Busca o company_id real do produto para garantir que o movimento ocorra no estoque certo
            SELECT company_id INTO prod_company_id FROM public.products WHERE id = item.product_id;
            
            -- Se não encontrar o produto (raro), usa o da expedição como fallback
            IF prod_company_id IS NULL THEN
                prod_company_id := NEW.company_id;
            END IF;

            -- Verifica se já existe um movimento de estoque para esta expedição e produto
            IF NOT EXISTS (
                SELECT 1 FROM public.stock_movements 
                WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
            ) THEN
                INSERT INTO public.stock_movements (
                    company_id, 
                    product_id, 
                    type, 
                    quantity, 
                    reference_id, 
                    created_by, 
                    notes
                ) VALUES (
                    prod_company_id, 
                    item.product_id, 
                    'saida', 
                    item.quantity, 
                    NEW.id, 
                    NEW.created_by,
                    'Saída automática - Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text)
                );
            END IF;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$;