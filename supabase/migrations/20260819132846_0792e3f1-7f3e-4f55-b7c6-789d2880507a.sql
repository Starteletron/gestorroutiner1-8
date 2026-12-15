
CREATE OR REPLACE FUNCTION public.process_merchandise_return(p_return_id uuid, p_expedition_id uuid, p_items jsonb, p_user_id uuid DEFAULT auth.uid())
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
    v_orig_movement_id uuid;
    v_orig_company_id uuid;
    v_orig_warehouse_id uuid;
    v_orig_qty numeric;
    v_returned_qty numeric;
BEGIN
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

        -- 1. Find the original 'saida' movement for this expedition item
        -- We filter by expedition_id (reference_id) and product_id
        SELECT id, company_id, warehouse_id, quantity 
        INTO v_orig_movement_id, v_orig_company_id, v_orig_warehouse_id, v_orig_qty
        FROM public.warehouse_stock_movements
        WHERE reference_id = p_expedition_id 
          AND product_id = v_product_id
          AND type = 'saida'
        ORDER BY created_at DESC
        LIMIT 1;

        IF v_orig_movement_id IS NULL THEN
            -- Fallback 1: Use values from expedition itself if movement not found
            SELECT company_id, warehouse_id INTO v_orig_company_id, v_orig_warehouse_id
            FROM public.warehouse_expeditions
            WHERE id = p_expedition_id;
        END IF;

        -- Fallback 2: Use values from expedition item if movement not found or company_id still null
        IF v_orig_company_id IS NULL THEN
            SELECT source_company_id INTO v_orig_company_id
            FROM public.warehouse_expedition_items
            WHERE id = v_exp_item_id;
        END IF;

        -- Final safety check for company_id
        IF v_orig_company_id IS NULL THEN
             SELECT company_id INTO v_orig_company_id
             FROM public.products
             WHERE id = v_product_id;
        END IF;

        IF v_orig_company_id IS NULL THEN
            RAISE EXCEPTION 'Não foi possível determinar um company_id válido para o item % (Produto %)', v_exp_item_id, v_product_id;
        END IF;

        -- 2. Validation: check if quantity to return is valid
        SELECT COALESCE(SUM(quantity), 0) INTO v_returned_qty
        FROM public.warehouse_return_items
        WHERE expedition_item_id = v_exp_item_id;

        -- If we found the original movement, use its quantity for validation.
        -- Otherwise, we might skip strict validation if we can't find original shipment qty,
        -- but usually v_orig_qty will be populated from the movement.
        IF v_orig_qty IS NOT NULL AND (v_returned_qty + v_qty) > v_orig_qty THEN
            RAISE EXCEPTION 'Quantidade a retornar (%) excede a quantidade originalmente expedida (%)', (v_returned_qty + v_qty), v_orig_qty;
        END IF;

        -- 3. Insert into warehouse_return_items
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

        -- 4. Restore product stock
        UPDATE public.products
        SET stock_quantity = COALESCE(stock_quantity, 0) + v_qty
        WHERE id = v_product_id;

        -- 5. Restore serial numbers status if any
        IF array_length(v_sn_ids, 1) > 0 THEN
            UPDATE public.standalone_serials
            SET status = 'disponivel',
                updated_at = now()
            WHERE id = ANY(v_sn_ids);
        END IF;

        -- 6. Log stock movement for return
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
            v_orig_company_id,
            v_product_id,
            v_orig_warehouse_id,
            'retorno',
            v_qty,
            'Retorno de mercadoria (Ref: ' || p_expedition_id || ')',
            p_return_id,
            'warehouse_return',
            p_user_id
        );
    END LOOP;
END;
$function$;
