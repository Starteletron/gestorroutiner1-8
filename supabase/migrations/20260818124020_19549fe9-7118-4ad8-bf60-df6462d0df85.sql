-- 7. Function to process merchandise return
CREATE OR REPLACE FUNCTION public.process_merchandise_return(
    p_return_id uuid,
    p_expedition_id uuid,
    p_items jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item RECORD;
    v_exp_item_id uuid;
    v_product_id uuid;
    v_qty numeric;
    v_sn_ids uuid[];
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
        SET stock_quantity = stock_quantity + v_qty
        WHERE id = v_product_id;

        -- 3. Restore serial numbers status if any
        IF array_length(v_sn_ids, 1) > 0 THEN
            UPDATE public.standalone_serials
            SET status = 'Disponível',
                updated_at = now()
            WHERE id = ANY(v_sn_ids);
        END IF;
    END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb) TO service_role;
