CREATE OR REPLACE FUNCTION public.process_merchandise_return(
    p_return_id uuid, 
    p_expedition_id uuid, 
    p_items jsonb, 
    p_user_id uuid DEFAULT auth.uid()
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_item RECORD;
    v_exp_item_id uuid;
    v_product_id uuid;
    v_qty numeric;
    v_sn_ids uuid[];
    v_company_id uuid;
    v_warehouse_id uuid;
    v_company_exists boolean;
BEGIN
    -- Get company and warehouse info from expedition
    SELECT company_id, warehouse_id INTO v_company_id, v_warehouse_id
    FROM public.warehouse_expeditions
    WHERE id = p_expedition_id;

    -- Safety check: verify company_id exists in companies table
    SELECT EXISTS(SELECT 1 FROM public.companies WHERE id = v_company_id) INTO v_company_exists;
    
    IF v_company_id IS NULL OR NOT v_company_exists THEN
        -- If expedition company_id is invalid, try to get it from the product of the first item
        -- This is a fallback to ensure the foreign key constraint is satisfied
        SELECT company_id INTO v_company_id
        FROM public.products
        WHERE id = ((p_items->0->>'product_id')::uuid)
        LIMIT 1;
    END IF;

    -- If still null, we cannot proceed as it will violate FK
    IF v_company_id IS NULL THEN
        RAISE EXCEPTION 'Não foi possível determinar o company_id válido para o retorno.';
    END IF;

    -- Loop through the items to return
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_exp_item_id := (v_item.value->>'expedition_item_id')::uuid;
        v_product_id := (v_item.value->>'product_id')::uuid;
        v_qty := (v_item.value->>'quantity')::numeric;
        
        -- Extract SN IDs safely
        IF v_item.value ? 'serial_number_ids' AND jsonb_typeof(v_item.value->'serial_number_ids') = 'array' THEN
            v_sn_ids := ARRAY(SELECT jsonb_array_elements_text(v_item.value->'serial_number_ids')::uuid);
        ELSE
            v_sn_ids := '{}';
        END IF;

        -- 1. Insert into warehouse_return_items
        INSERT INTO public.warehouse_return_items (
            return_id,
            expedition_item_id,
            product_id,
            quantity,
            serial_number_ids
        ) VALUES (
            p_return_id,
            v_exp_item_id,
            v_product_id,
            v_qty,
            v_sn_ids
        );

        -- 2. Restore product stock
        UPDATE public.products
        SET stock_quantity = COALESCE(stock_quantity, 0) + v_qty
        WHERE id = v_product_id;

        -- 3. Restore serial numbers status if any
        IF array_length(v_sn_ids, 1) > 0 THEN
            UPDATE public.standalone_serials
            SET status = 'disponivel',
                updated_at = now()
            WHERE id = ANY(v_sn_ids);
        END IF;

        -- 4. Log stock movement for return
        INSERT INTO public.warehouse_stock_movements (
            company_id,
            product_id,
            warehouse_id,
            type,
            quantity,
            reason,
            reference_id,
            reference_type,
            created_by
        ) VALUES (
            v_company_id,
            v_product_id,
            v_warehouse_id,
            'retorno',
            v_qty,
            'Retorno de mercadoria da expedição ' || p_expedition_id,
            p_return_id,
            'return',
            COALESCE(p_user_id, auth.uid())
        );
    END LOOP;
END;
$function$;