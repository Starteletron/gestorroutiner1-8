CREATE TABLE IF NOT EXISTS public.warehouse_stock_movements (
    id uuid primary key default gen_random_uuid(),
    company_id uuid references auth.users(id) on delete cascade not null,
    product_id uuid references public.products(id) on delete cascade not null,
    warehouse_id uuid references public.warehouses(id) on delete set null,
    type text not null check (type in ('entrada', 'saida', 'ajuste_entrada', 'ajuste_saida', 'retorno')),
    quantity numeric not null,
    reason text,
    reference_id uuid, -- ID da expedição, compra ou retorno
    reference_type text, -- 'expedition', 'purchase', 'return'
    created_at timestamptz default now(),
    created_by uuid references auth.users(id)
);

GRANT SELECT, INSERT ON public.warehouse_stock_movements TO authenticated;
GRANT ALL ON public.warehouse_stock_movements TO service_role;

ALTER TABLE public.warehouse_stock_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their company movements"
ON public.warehouse_stock_movements FOR SELECT
TO authenticated
USING (company_id = auth.uid());

CREATE POLICY "Users can insert their company movements"
ON public.warehouse_stock_movements FOR INSERT
TO authenticated
WITH CHECK (company_id = auth.uid());

-- Recreate process_merchandise_return to include stock movement logging
CREATE OR REPLACE FUNCTION public.process_merchandise_return(p_return_id uuid, p_expedition_id uuid, p_items jsonb)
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
BEGIN
    -- Get company and warehouse info from expedition
    SELECT company_id, warehouse_id INTO v_company_id, v_warehouse_id
    FROM public.warehouse_expeditions
    WHERE id = p_expedition_id;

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
            SET status = 'Disponível',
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
            auth.uid()
        );
    END LOOP;
END;
$function$;