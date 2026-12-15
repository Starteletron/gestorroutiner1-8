DROP FUNCTION IF EXISTS public.process_merchandise_return(uuid, uuid, jsonb, text, uuid);
DROP FUNCTION IF EXISTS public.process_merchandise_return(uuid, uuid, jsonb, uuid);

CREATE OR REPLACE FUNCTION public.process_merchandise_return(
    p_return_id uuid,
    p_expedition_id uuid,
    p_items jsonb,
    p_user_id uuid DEFAULT NULL
) RETURNS void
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
    v_orig_company_id uuid;
    v_orig_warehouse_id uuid;
    v_orig_qty numeric;
    v_returned_qty numeric;
    v_exp_company_id uuid;
    v_exp_numero_nota text;
    v_total_expedited numeric := 0;
    v_total_returned numeric := 0;
    v_snapshot jsonb;
    v_item_qty numeric;
    v_kit_instance_id uuid;
    v_comp RECORD;
BEGIN
    SELECT company_id, numero_nota INTO v_exp_company_id, v_exp_numero_nota
    FROM public.warehouse_expeditions
    WHERE id = p_expedition_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_exp_item_id := (v_item.value->>'expedition_item_id')::uuid;
        v_product_id := (v_item.value->>'product_id')::uuid;
        v_qty := (v_item.value->>'quantity')::numeric;

        IF v_qty IS NULL OR v_qty <= 0 THEN
            CONTINUE;
        END IF;

        IF v_item.value ? 'serial_number_ids' AND jsonb_typeof(v_item.value->'serial_number_ids') = 'array' THEN
            v_sn_ids := ARRAY(SELECT jsonb_array_elements_text(v_item.value->'serial_number_ids')::uuid);
        ELSE
            v_sn_ids := '{}';
        END IF;

        -- Empresa/almoxarifado de origem
        SELECT company_id, warehouse_id
          INTO v_orig_company_id, v_orig_warehouse_id
        FROM public.warehouse_stock_movements
        WHERE reference_id = p_expedition_id
          AND product_id = v_product_id
          AND type = 'saida'
        ORDER BY created_at DESC
        LIMIT 1;

        IF v_orig_company_id IS NULL THEN
            SELECT company_id INTO v_orig_company_id
            FROM public.stock_movements
            WHERE reference_id = p_expedition_id
              AND product_id = v_product_id
              AND type = 'saida'
            ORDER BY created_at DESC
            LIMIT 1;
        END IF;

        IF v_orig_company_id IS NULL THEN
            v_orig_company_id := v_exp_company_id;
        END IF;

        IF v_orig_company_id IS NULL THEN
            SELECT source_company_id INTO v_orig_company_id
            FROM public.warehouse_expedition_items
            WHERE id = v_exp_item_id;
        END IF;

        IF v_orig_company_id IS NULL THEN
            SELECT company_id INTO v_orig_company_id
            FROM public.products
            WHERE id = v_product_id;
        END IF;

        IF v_orig_company_id IS NULL THEN
            RAISE EXCEPTION 'Não foi possível determinar um company_id válido para o item % (Produto %)', v_exp_item_id, v_product_id;
        END IF;

        -- Quantidade originalmente expedida: item da expedição (fonte confiável)
        v_orig_qty := NULL;
        IF v_exp_item_id IS NOT NULL THEN
            SELECT quantity INTO v_orig_qty
            FROM public.warehouse_expedition_items
            WHERE id = v_exp_item_id;
        END IF;

        IF v_orig_qty IS NULL THEN
            SELECT COALESCE(SUM(quantity), 0) INTO v_orig_qty
            FROM public.stock_movements
            WHERE reference_id = p_expedition_id
              AND product_id = v_product_id
              AND type = 'saida';
            IF v_orig_qty = 0 THEN
                v_orig_qty := NULL;
            END IF;
        END IF;

        -- Já retornado anteriormente
        IF v_exp_item_id IS NOT NULL THEN
            SELECT COALESCE(SUM(wri.quantity), 0) INTO v_returned_qty
            FROM public.warehouse_return_items wri
            WHERE wri.expedition_item_id = v_exp_item_id;
        ELSE
            SELECT COALESCE(SUM(wri.quantity), 0) INTO v_returned_qty
            FROM public.warehouse_return_items wri
            JOIN public.warehouse_returns wr ON wr.id = wri.return_id
            WHERE wr.expedition_id = p_expedition_id
              AND wri.product_id = v_product_id;
        END IF;

        IF v_orig_qty IS NOT NULL AND (v_returned_qty + v_qty) > v_orig_qty THEN
            RAISE EXCEPTION 'Quantidade a retornar (%) excede o saldo retornável (%). Já retornado: %.',
                v_qty, GREATEST(v_orig_qty - v_returned_qty, 0), v_returned_qty;
        END IF;

        INSERT INTO public.warehouse_return_items (
            return_id, expedition_item_id, product_id, quantity, serial_number_ids
        ) VALUES (
            p_return_id, v_exp_item_id, v_product_id, v_qty, v_sn_ids
        );

        IF array_length(v_sn_ids, 1) > 0 THEN
            UPDATE public.standalone_serials
            SET status = 'disponivel', updated_at = now(), expedition_id = NULL
            WHERE id = ANY(v_sn_ids);

            UPDATE public.product_serial_numbers
            SET status = 'disponivel'
            WHERE id = ANY(v_sn_ids);
        END IF;

        -- Rastro no armazém (não altera saldo)
        INSERT INTO public.warehouse_stock_movements (
            company_id, product_id, warehouse_id, type, quantity, reason,
            reference_id, reference_type, created_by
        ) VALUES (
            v_orig_company_id, v_product_id, v_orig_warehouse_id, 'retorno', v_qty,
            'Retorno de mercadoria (Ref: ' || p_expedition_id || ')',
            p_return_id, 'warehouse_return', p_user_id
        );

        -- Entrada de estoque: o trigger trigger_update_stock atualiza products.stock_quantity
        INSERT INTO public.stock_movements (
            company_id, product_id, type, quantity, notes, reference_id, created_by
        ) VALUES (
            v_orig_company_id, v_product_id, 'entrada', v_qty,
            'Retorno de mercadoria (Expedição NF: ' || COALESCE(v_exp_numero_nota, p_expedition_id::text) || ')',
            p_expedition_id, p_user_id
        );

        -- Componentes de kit montado na hora (kit com estoque próprio não devolve componentes)
        v_snapshot := NULL;
        v_item_qty := NULL;
        v_kit_instance_id := NULL;
        SELECT kit_components_snapshot, quantity, source_kit_instance_id
          INTO v_snapshot, v_item_qty, v_kit_instance_id
        FROM public.warehouse_expedition_items
        WHERE id = v_exp_item_id;

        IF v_snapshot IS NOT NULL AND jsonb_typeof(v_snapshot) = 'array' AND COALESCE(v_item_qty, 0) > 0
           AND NOT public.is_stocked_kit_product(v_product_id, v_kit_instance_id) THEN
            FOR v_comp IN
                SELECT (e->>'product_id')::uuid AS product_id,
                       COALESCE((e->>'quantity_per_kit')::numeric, 1) * v_qty AS qty
                FROM jsonb_array_elements(v_snapshot) e
                WHERE (e->>'product_id') IS NOT NULL
                  AND (e->>'product_id') <> ''
                  AND COALESCE((e->>'deduct_stock')::boolean, true) = true
            LOOP
                IF v_comp.qty > 0 THEN
                    INSERT INTO public.stock_movements (
                        company_id, product_id, type, quantity, notes, reference_id, created_by
                    ) VALUES (
                        v_orig_company_id, v_comp.product_id, 'entrada', v_comp.qty,
                        'Retorno de mercadoria - Componente do kit (Expedição NF: ' || COALESCE(v_exp_numero_nota, p_expedition_id::text) || ')',
                        p_expedition_id, p_user_id
                    );
                END IF;
            END LOOP;
        END IF;
    END LOOP;

    SELECT COALESCE(SUM(quantity), 0) INTO v_total_expedited
    FROM public.warehouse_expedition_items
    WHERE expedition_id = p_expedition_id;

    SELECT COALESCE(SUM(wri.quantity), 0) INTO v_total_returned
    FROM public.warehouse_return_items wri
    JOIN public.warehouse_returns wr ON wr.id = wri.return_id
    WHERE wr.expedition_id = p_expedition_id;

    IF v_total_expedited > 0 AND v_total_returned >= v_total_expedited THEN
        UPDATE public.warehouse_expeditions
        SET baixa_estoque = false
        WHERE id = p_expedition_id;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_merchandise_return(uuid, uuid, jsonb, uuid) TO authenticated, service_role;