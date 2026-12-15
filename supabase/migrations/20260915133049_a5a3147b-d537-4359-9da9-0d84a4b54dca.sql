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
    target_ref_table TEXT;
    target_baixa BOOLEAN;
    should_process BOOLEAN := FALSE;
    should_reverse BOOLEAN := FALSE;
    is_cancel BOOLEAN := FALSE;
    v_targets JSONB := '{}'::jsonb;
    v_cum NUMERIC;
    v_net NUMERIC;
    v_to_move NUMERIC;
    v_rec RECORD;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_ref_table := 'warehouse_expeditions';
        IF COALESCE(NEW.baixa_estoque, FALSE) = TRUE
           AND NEW.status IN ('expedido', 'concluido')
           AND (OLD IS NULL OR COALESCE(OLD.baixa_estoque, FALSE) = FALSE OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            is_cancel := TRUE;
            should_reverse := COALESCE(OLD.baixa_estoque, FALSE) = TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_ref_table := 'warehouse_separations';
        IF NEW.status = 'expedido' AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        target_ref_table := 'warehouse_expeditions';
        SELECT status, company_id, created_by, numero_nota, baixa_estoque
          INTO target_status, target_company_id, target_created_by, target_ref_name, target_baixa
          FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        IF COALESCE(target_baixa, FALSE) = TRUE AND target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        target_ref_table := 'warehouse_separations';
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
            SELECT i.id AS item_id, i.product_id, i.product_name, i.quantity,
                   i.serial_number_ids, i.source_company_id, i.kit_action,
                   i.source_kit_instance_id, i.kit_replacement_serial_id
              FROM (
                    SELECT id, product_id, product_name, quantity, serial_number_ids,
                           source_company_id, kit_action, source_kit_instance_id,
                           kit_replacement_serial_id, expedition_id AS parent_id
                      FROM public.warehouse_expedition_items
                    UNION ALL
                    SELECT id, product_id, product_name, quantity, serial_number_ids,
                           source_company_id, kit_action, source_kit_instance_id,
                           kit_replacement_serial_id, separation_id AS parent_id
                      FROM public.warehouse_separation_items
                   ) i
             WHERE i.parent_id = target_id
               AND i.product_id IS NOT NULL
               AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
                v_sn UUID;
                v_sn_list TEXT;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);

                IF item.kit_action IS NOT NULL AND item.source_kit_instance_id IS NOT NULL THEN
                    IF item.kit_action = 'substituir' AND item.kit_replacement_serial_id IS NOT NULL THEN
                        UPDATE public.kit_instances SET status = 'ativo', updated_at = now()
                         WHERE id = item.source_kit_instance_id;
                    ELSIF item.kit_action = 'desmembrar' THEN
                        UPDATE public.kit_instances SET status = 'desmembrado', updated_at = now()
                         WHERE id = item.source_kit_instance_id;
                    END IF;
                END IF;

                v_sn_list := NULL;
                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    FOREACH v_sn IN ARRAY item.serial_number_ids LOOP
                        UPDATE public.product_serial_numbers SET status = 'vendido', updated_at = now() WHERE id = v_sn;
                        UPDATE public.standalone_serials SET status = 'expedido', expedition_id = target_id, updated_at = now() WHERE id = v_sn;
                    END LOOP;
                    SELECT string_agg(sn, ', ') INTO v_sn_list FROM (
                        SELECT serial_number AS sn FROM public.product_serial_numbers WHERE id = ANY(item.serial_number_ids)
                        UNION
                        SELECT serial_number AS sn FROM public.standalone_serials WHERE id = ANY(item.serial_number_ids)
                    ) s;
                END IF;

                v_cum := COALESCE((v_targets ->> item.product_id::text)::numeric, 0) + COALESCE(item.quantity, 0);
                v_targets := jsonb_set(v_targets, ARRAY[item.product_id::text], to_jsonb(v_cum), true);

                SELECT COALESCE(SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity WHEN sm.type = 'entrada' THEN -sm.quantity ELSE 0 END), 0)
                  INTO v_net
                  FROM public.stock_movements sm
                 WHERE sm.reference_id = target_id AND sm.product_id = item.product_id;

                v_to_move := v_cum - v_net;
                IF v_to_move > 0 THEN
                    INSERT INTO public.stock_movements (product_id, company_id, type, quantity, notes, reference_id, created_by)
                    VALUES (item.product_id, final_company_id, 'saida', v_to_move,
                            'Saída automática - ' || target_ref_name ||
                            CASE WHEN v_sn_list IS NOT NULL AND v_sn_list <> '' THEN ' | SN: ' || v_sn_list ELSE '' END,
                            target_id, target_created_by);
                END IF;
            END;
        END LOOP;

        IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
            FOR v_rec IN
                WITH targets AS (
                    SELECT i.product_id, SUM(COALESCE(i.quantity, 0)) AS qty,
                           MIN(COALESCE(i.source_company_id, target_company_id)::text)::uuid AS cid
                      FROM public.warehouse_expedition_items i
                     WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
                     GROUP BY i.product_id
                ), nets AS (
                    SELECT sm.product_id,
                           SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity WHEN sm.type = 'entrada' THEN -sm.quantity ELSE 0 END) AS net,
                           MIN(sm.company_id::text)::uuid AS cid
                      FROM public.stock_movements sm
                     WHERE sm.reference_id = target_id AND sm.product_id IS NOT NULL
                     GROUP BY sm.product_id
                )
                SELECT n.product_id, COALESCE(t.cid, n.cid, target_company_id) AS cid,
                       n.net - COALESCE(t.qty, 0) AS excess
                  FROM nets n LEFT JOIN targets t ON t.product_id = n.product_id
                 WHERE n.net - COALESCE(t.qty, 0) > 0
            LOOP
                INSERT INTO public.stock_movements (product_id, company_id, type, quantity, notes, reference_id, created_by)
                VALUES (v_rec.product_id, v_rec.cid, 'entrada', v_rec.excess,
                        'Ajuste automático - ' || target_ref_name || ' | composição não movimenta estoque',
                        target_id, target_created_by);
            END LOOP;
        END IF;
    END IF;

    IF should_reverse THEN
        UPDATE public.product_serial_numbers sn
           SET status = 'disponivel', updated_at = now()
          FROM public.warehouse_expedition_items i
         WHERE i.expedition_id = target_id AND sn.id = ANY(i.serial_number_ids);

        UPDATE public.standalone_serials ss
           SET status = 'disponivel', expedition_id = NULL, updated_at = now()
          FROM public.warehouse_expedition_items i
         WHERE i.expedition_id = target_id AND ss.id = ANY(i.serial_number_ids);

        FOR v_rec IN
            WITH main_products AS (
                SELECT DISTINCT product_id FROM public.warehouse_expedition_items
                 WHERE expedition_id = target_id AND product_id IS NOT NULL
            )
            SELECT sm.product_id,
                   SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity WHEN sm.type = 'entrada' THEN -sm.quantity ELSE 0 END) AS net,
                   MIN(sm.company_id::text)::uuid AS cid
              FROM public.stock_movements sm
              JOIN main_products mp ON mp.product_id = sm.product_id
             WHERE sm.reference_id = target_id
             GROUP BY sm.product_id
            HAVING SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity WHEN sm.type = 'entrada' THEN -sm.quantity ELSE 0 END) > 0
        LOOP
            INSERT INTO public.stock_movements (product_id, company_id, type, quantity, notes, reference_id, created_by)
            VALUES (v_rec.product_id, COALESCE(v_rec.cid, target_company_id), 'entrada', v_rec.net,
                    'Devolução automática - ' || target_ref_name, target_id, target_created_by);
        END LOOP;
    END IF;

    IF is_cancel THEN
        DELETE FROM public.company_financial_transactions
         WHERE reference_id = target_id AND reference_type IN ('warehouse_expedition_payment', 'warehouse_expedition');
        DELETE FROM public.warehouse_expedition_payments WHERE expedition_id = target_id;
        UPDATE public.standalone_serials SET status = 'disponivel', expedition_id = NULL, updated_at = now()
         WHERE expedition_id = target_id AND status = 'expedido';
        UPDATE public.warehouse_expeditions SET baixa_estoque = FALSE
         WHERE id = target_id AND COALESCE(baixa_estoque, FALSE) = TRUE;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.process_merchandise_return(
    p_return_id uuid,
    p_expedition_id uuid,
    p_items jsonb,
    p_user_id uuid DEFAULT NULL::uuid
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
    v_orig_company_id uuid;
    v_orig_warehouse_id uuid;
    v_orig_qty numeric;
    v_returned_qty numeric;
    v_exp_company_id uuid;
    v_exp_numero_nota text;
    v_total_expedited numeric := 0;
    v_total_returned numeric := 0;
BEGIN
    SELECT company_id, numero_nota INTO v_exp_company_id, v_exp_numero_nota
      FROM public.warehouse_expeditions WHERE id = p_expedition_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_exp_item_id := (v_item.value->>'expedition_item_id')::uuid;
        v_product_id := (v_item.value->>'product_id')::uuid;
        v_qty := (v_item.value->>'quantity')::numeric;
        IF v_qty IS NULL OR v_qty <= 0 THEN CONTINUE; END IF;

        IF v_item.value ? 'serial_number_ids' AND jsonb_typeof(v_item.value->'serial_number_ids') = 'array' THEN
            v_sn_ids := ARRAY(SELECT jsonb_array_elements_text(v_item.value->'serial_number_ids')::uuid);
        ELSE
            v_sn_ids := '{}';
        END IF;

        SELECT company_id, warehouse_id INTO v_orig_company_id, v_orig_warehouse_id
          FROM public.warehouse_stock_movements
         WHERE reference_id = p_expedition_id AND product_id = v_product_id AND type = 'saida'
         ORDER BY created_at DESC LIMIT 1;
        IF v_orig_company_id IS NULL THEN
            SELECT company_id INTO v_orig_company_id FROM public.stock_movements
             WHERE reference_id = p_expedition_id AND product_id = v_product_id AND type = 'saida'
             ORDER BY created_at DESC LIMIT 1;
        END IF;
        IF v_orig_company_id IS NULL THEN
            SELECT COALESCE(source_company_id, v_exp_company_id) INTO v_orig_company_id
              FROM public.warehouse_expedition_items WHERE id = v_exp_item_id;
        END IF;
        IF v_orig_company_id IS NULL THEN
            SELECT company_id INTO v_orig_company_id FROM public.products WHERE id = v_product_id;
        END IF;
        IF v_orig_company_id IS NULL THEN
            RAISE EXCEPTION 'Não foi possível determinar a empresa de origem do produto %.', v_product_id;
        END IF;

        SELECT quantity INTO v_orig_qty FROM public.warehouse_expedition_items
         WHERE id = v_exp_item_id AND expedition_id = p_expedition_id AND product_id = v_product_id;
        IF v_orig_qty IS NULL THEN
            RAISE EXCEPTION 'Item de expedição inválido para o produto %.', v_product_id;
        END IF;

        SELECT COALESCE(SUM(wri.quantity), 0) INTO v_returned_qty
          FROM public.warehouse_return_items wri
         WHERE wri.expedition_item_id = v_exp_item_id;
        IF v_returned_qty + v_qty > v_orig_qty THEN
            RAISE EXCEPTION 'Quantidade a retornar (%) excede o saldo retornável (%). Já retornado: %.',
                v_qty, GREATEST(v_orig_qty - v_returned_qty, 0), v_returned_qty;
        END IF;

        INSERT INTO public.warehouse_return_items (return_id, expedition_item_id, product_id, quantity, serial_number_ids)
        VALUES (p_return_id, v_exp_item_id, v_product_id, v_qty, v_sn_ids);

        IF array_length(v_sn_ids, 1) > 0 THEN
            UPDATE public.standalone_serials SET status = 'disponivel', updated_at = now(), expedition_id = NULL
             WHERE id = ANY(v_sn_ids);
            UPDATE public.product_serial_numbers SET status = 'disponivel', updated_at = now()
             WHERE id = ANY(v_sn_ids);
        END IF;

        INSERT INTO public.warehouse_stock_movements
            (company_id, product_id, warehouse_id, type, quantity, reason, reference_id, reference_type, created_by)
        VALUES
            (v_orig_company_id, v_product_id, v_orig_warehouse_id, 'retorno', v_qty,
             'Retorno de mercadoria (Ref: ' || p_expedition_id || ')', p_return_id, 'warehouse_return', p_user_id);

        INSERT INTO public.stock_movements
            (company_id, product_id, type, quantity, notes, reference_id, created_by)
        VALUES
            (v_orig_company_id, v_product_id, 'entrada', v_qty,
             'Retorno de mercadoria (Expedição NF: ' || COALESCE(v_exp_numero_nota, p_expedition_id::text) || ')',
             p_expedition_id, p_user_id);
    END LOOP;

    SELECT COALESCE(SUM(quantity), 0) INTO v_total_expedited
      FROM public.warehouse_expedition_items WHERE expedition_id = p_expedition_id;
    SELECT COALESCE(SUM(wri.quantity), 0) INTO v_total_returned
      FROM public.warehouse_return_items wri
      JOIN public.warehouse_returns wr ON wr.id = wri.return_id
     WHERE wr.expedition_id = p_expedition_id;

    IF v_total_expedited > 0 AND v_total_returned >= v_total_expedited THEN
        UPDATE public.warehouse_expeditions SET baixa_estoque = false WHERE id = p_expedition_id;
    END IF;
END;
$function$;