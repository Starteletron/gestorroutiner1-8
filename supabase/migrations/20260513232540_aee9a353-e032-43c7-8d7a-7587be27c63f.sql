-- 1. Melhorar a função de movimento de estoque para lidar com transições de status
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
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
            -- Verifica se já existe um movimento de estoque para esta expedição e produto
            -- para evitar duplicidade em redespachos/erros de rede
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
                    NEW.company_id, 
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

-- 2. Corrigir retroativamente a expedição 000507 (Wxm Agriculture Solution LTDA)
-- O produto b8ff01e8-b714-4d8a-8629-facd5c324e59 (T50-Spray Tank (40L)) tem estoque 14 mas foram expedidos 12.
-- Devemos criar o movimento de estoque caso ele não exista, o que acionará o trigger de atualização de stock_quantity.

DO $$
DECLARE
    v_expedition_id UUID := 'ce903798-2f49-41a4-a1ad-8036118b1684';
    v_product_id UUID := 'b8ff01e8-b714-4d8a-8629-facd5c324e59';
    v_company_id UUID;
    v_created_by UUID;
    v_quantity NUMERIC;
    v_numero_nota TEXT;
BEGIN
    SELECT company_id, created_by, numero_nota INTO v_company_id, v_created_by, v_numero_nota
    FROM public.warehouse_expeditions WHERE id = v_expedition_id;

    SELECT quantity INTO v_quantity
    FROM public.warehouse_expedition_items 
    WHERE expedition_id = v_expedition_id AND product_id = v_product_id;

    IF v_company_id IS NOT NULL AND v_quantity IS NOT NULL THEN
        -- Verifica se o movimento já existe
        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements 
            WHERE reference_id = v_expedition_id AND product_id = v_product_id AND type = 'saida'
        ) THEN
            -- Insere o movimento que falta
            INSERT INTO public.stock_movements (
                company_id, 
                product_id, 
                type, 
                quantity, 
                reference_id, 
                created_by, 
                notes
            ) VALUES (
                v_company_id, 
                v_product_id, 
                'saida', 
                v_quantity, 
                v_expedition_id, 
                v_created_by,
                'Correção retroativa - Saída Expedição NF ' || COALESCE(v_numero_nota, v_expedition_id::text)
            );
        END IF;
    END IF;
END $$;
