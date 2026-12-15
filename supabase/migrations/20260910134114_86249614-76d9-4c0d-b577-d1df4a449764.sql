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
           AND (NEW.status IN ('expedido', 'concluido'))
           AND (OLD IS NULL OR COALESCE(OLD.baixa_estoque, FALSE) = FALSE OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id; target_company_id := NEW.company_id; target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            is_cancel := TRUE;
            should_reverse := COALESCE(OLD.baixa_estoque, FALSE) = TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_ref_table := 'warehouse_separations';
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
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
            SELECT i.id as item_id, i.product_id, i.product_name, i.quantity, i.serial_number_ids, i.source_company_id,
                   i.kit_action, i.source_kit_instance_id, i.kit_replacement_serial_id, i.kit_components_snapshot,
                   i.component_selections
            FROM (
                SELECT id, product_id, product_name, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       kit_components_snapshot,
                       component_selections,
                       expedition_id as parent_id
                FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, product_name, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       NULL::jsonb as kit_components_snapshot,
                       NULL::jsonb as component_selections,
                       separation_id as parent_id
                FROM public.warehouse_separation_items
            ) i
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
                v_sn UUID;
                v_sn_list TEXT;
                v_comp RECORD;
                v_comp_sn_ids UUID[];
                v_comp_sn_list TEXT;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);

                IF item.kit_action IS NOT NULL AND item.source_kit_instance_id IS NOT NULL THEN
                    IF item.kit_action = 'substituir' AND item.kit_replacement_serial_id IS NOT NULL THEN
                        UPDATE public.kit_instances
                           SET status = 'ativo', updated_at = now()
                         WHERE id = item.source_kit_instance_id;
                    ELSIF item.kit_action = 'desmembrar' THEN
                        UPDATE public.kit_instances
                           SET status = 'desmembrado', updated_at = now()
                         WHERE id = item.source_kit_instance_id;
                    END IF;
                END IF;

                v_sn_list := NULL;

                IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                    FOREACH v_sn IN ARRAY item.serial_number_ids LOOP
                        UPDATE public.product_serial_numbers
                           SET status = 'vendido', updated_at = now()
                         WHERE id = v_sn;

                        UPDATE public.standalone_serials
                           SET status = 'expedido', expedition_id = target_id, updated_at = now()
                         WHERE id = v_sn;
                    END LOOP;

                    SELECT string_agg(sn, ', ') INTO v_sn_list FROM (
                        SELECT serial_number AS sn FROM public.product_serial_numbers WHERE id = ANY(item.serial_number_ids)
                        UNION
                        SELECT serial_number AS sn FROM public.standalone_serials WHERE id = ANY(item.serial_number_ids)
                    ) s;
                END IF;

                -- Alvo acumulado deste produto nesta expedição/separação
                v_cum := COALESCE((v_targets ->> item.product_id::text)::numeric, 0) + COALESCE(item.quantity, 0);
                v_targets := jsonb_set(v_targets, ARRAY[item.product_id::text], to_jsonb(v_cum), true);

                SELECT COALESCE(SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity
                                         WHEN sm.type = 'entrada' THEN -sm.quantity
                                         ELSE 0 END), 0)
                  INTO v_net
                  FROM public.stock_movements sm
                 WHERE sm.reference_id = target_id AND sm.product_id = item.product_id;

                v_to_move := v_cum - v_net;

                IF v_to_move > 0 THEN
                    INSERT INTO public.stock_movements (
                        product_id, company_id, type, quantity, notes,
                        reference_id, created_by
                    ) VALUES (
                        item.product_id, final_company_id, 'saida', v_to_move,
                        'Saída automática - ' || target_ref_name
                          || CASE WHEN v_sn_list IS NOT NULL AND v_sn_list <> '' THEN ' | SN: ' || v_sn_list ELSE '' END,
                        target_id, target_created_by
                    );
                END IF;

                IF item.kit_components_snapshot IS NOT NULL
                   AND jsonb_typeof(item.kit_components_snapshot) = 'array' THEN
                    FOR v_comp IN
                        SELECT (e->>'product_id')::uuid AS product_id,
                               COALESCE((e->>'total_quantity')::numeric,
                                        COALESCE((e->>'quantity_per_kit')::numeric, 1) * item.quantity) AS qty
                        FROM jsonb_array_elements(item.kit_components_snapshot) e
                        WHERE (e->>'product_id') IS NOT NULL AND (e->>'product_id') <> ''
                          AND COALESCE((e->>'deduct_stock')::boolean, true) = true
                    LOOP
                        IF v_comp.qty IS NOT NULL AND v_comp.qty > 0 THEN
                            v_comp_sn_ids := NULL;
                            v_comp_sn_list := NULL;

                            IF item.component_selections IS NOT NULL
                               AND jsonb_typeof(item.component_selections) = 'object'
                               AND jsonb_typeof(item.component_selections -> v_comp.product_id::text) = 'array' THEN
                                SELECT array_agg(x::uuid)
                                  INTO v_comp_sn_ids
                                  FROM jsonb_array_elements_text(item.component_selections -> v_comp.product_id::text) x
                                 WHERE x ~* '^[0-9a-f-]{36}$';
                            END IF;

                            IF v_comp_sn_ids IS NOT NULL AND array_length(v_comp_sn_ids, 1) > 0 THEN
                                UPDATE public.product_serial_numbers
                                   SET status = 'vendido', updated_at = now()
                                 WHERE id = ANY(v_comp_sn_ids);

                                UPDATE public.standalone_serials
                                   SET status = 'expedido', expedition_id = target_id, updated_at = now()
                                 WHERE id = ANY(v_comp_sn_ids);

                                SELECT string_agg(sn, ', ') INTO v_comp_sn_list FROM (
                                    SELECT serial_number AS sn FROM public.product_serial_numbers WHERE id = ANY(v_comp_sn_ids)
                                    UNION
                                    SELECT serial_number AS sn FROM public.standalone_serials WHERE id = ANY(v_comp_sn_ids)
                                ) s;
                            END IF;

                            v_cum := COALESCE((v_targets ->> v_comp.product_id::text)::numeric, 0) + v_comp.qty;
                            v_targets := jsonb_set(v_targets, ARRAY[v_comp.product_id::text], to_jsonb(v_cum), true);

                            SELECT COALESCE(SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity
                                                     WHEN sm.type = 'entrada' THEN -sm.quantity
                                                     ELSE 0 END), 0)
                              INTO v_net
                              FROM public.stock_movements sm
                             WHERE sm.reference_id = target_id AND sm.product_id = v_comp.product_id;

                            v_to_move := v_cum - v_net;

                            IF v_to_move > 0 THEN
                                INSERT INTO public.stock_movements (
                                    product_id, company_id, type, quantity, notes,
                                    reference_id, created_by
                                ) VALUES (
                                    v_comp.product_id, final_company_id, 'saida', v_to_move,
                                    'Saída automática - ' || target_ref_name
                                      || ' | Componente do kit ' || COALESCE(item.product_name, '')
                                      || CASE WHEN v_comp_sn_list IS NOT NULL AND v_comp_sn_list <> '' THEN ' | SN: ' || v_comp_sn_list ELSE '' END,
                                    target_id, target_created_by
                                );
                            END IF;
                        END IF;
                    END LOOP;
                END IF;
            END;
        END LOOP;

        -- Reconciliação: se houver estoque baixado a mais (itens reeditados/removidos), devolve a diferença
        IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
            FOR v_rec IN
                WITH targets AS (
                    SELECT i.product_id,
                           SUM(COALESCE(i.quantity, 0)) AS qty,
                           MIN(COALESCE(i.source_company_id, target_company_id)::text)::uuid AS cid
                      FROM public.warehouse_expedition_items i
                     WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
                     GROUP BY i.product_id
                    UNION ALL
                    SELECT (e->>'product_id')::uuid,
                           SUM(COALESCE((e->>'total_quantity')::numeric,
                                        COALESCE((e->>'quantity_per_kit')::numeric, 1) * COALESCE(i.quantity, 0))),
                           MIN(COALESCE(i.source_company_id, target_company_id)::text)::uuid
                      FROM public.warehouse_expedition_items i
                      CROSS JOIN LATERAL jsonb_array_elements(i.kit_components_snapshot) e
                     WHERE i.expedition_id = target_id
                       AND jsonb_typeof(i.kit_components_snapshot) = 'array'
                       AND (e->>'product_id') ~* '^[0-9a-f-]{36}$'
                       AND COALESCE((e->>'deduct_stock')::boolean, true) = true
                     GROUP BY (e->>'product_id')::uuid
                ), agg AS (
                    SELECT product_id, SUM(qty) AS qty, MIN(cid::text)::uuid AS cid
                      FROM targets GROUP BY product_id
                ), nets AS (
                    SELECT sm.product_id,
                           SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity
                                    WHEN sm.type = 'entrada' THEN -sm.quantity
                                    ELSE 0 END) AS net
                      FROM public.stock_movements sm
                     WHERE sm.reference_id = target_id AND sm.product_id IS NOT NULL
                     GROUP BY sm.product_id
                )
                SELECT n.product_id,
                       COALESCE(a.cid, target_company_id) AS cid,
                       n.net - COALESCE(a.qty, 0) AS excess
                  FROM nets n
                  LEFT JOIN agg a ON a.product_id = n.product_id
                 WHERE n.net - COALESCE(a.qty, 0) > 0
            LOOP
                INSERT INTO public.stock_movements (
                    product_id, company_id, type, quantity, notes, reference_id, created_by
                ) VALUES (
                    v_rec.product_id, v_rec.cid, 'entrada', v_rec.excess,
                    'Ajuste automático - ' || target_ref_name || ' | correção de baixa duplicada',
                    target_id, target_created_by
                );
            END LOOP;
        END IF;
    END IF;

    IF should_reverse THEN
        UPDATE public.product_serial_numbers sn
           SET status = 'disponivel', updated_at = now()
          FROM public.warehouse_expedition_items i
         WHERE i.expedition_id = target_id
           AND sn.id = ANY(i.serial_number_ids);

        UPDATE public.standalone_serials ss
           SET status = 'disponivel', expedition_id = NULL, updated_at = now()
          FROM public.warehouse_expedition_items i
         WHERE i.expedition_id = target_id
           AND ss.id = ANY(i.serial_number_ids);

        UPDATE public.product_serial_numbers sn
           SET status = 'disponivel', updated_at = now()
          FROM public.warehouse_expedition_items i,
               LATERAL jsonb_each(COALESCE(i.component_selections, '{}'::jsonb)) kv,
               LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(kv.value) = 'array' THEN kv.value ELSE '[]'::jsonb END) x
         WHERE i.expedition_id = target_id
           AND x ~* '^[0-9a-f-]{36}$'
           AND sn.id = x::uuid;

        UPDATE public.standalone_serials ss
           SET status = 'disponivel', expedition_id = NULL, updated_at = now()
          FROM public.warehouse_expedition_items i,
               LATERAL jsonb_each(COALESCE(i.component_selections, '{}'::jsonb)) kv,
               LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(kv.value) = 'array' THEN kv.value ELSE '[]'::jsonb END) x
         WHERE i.expedition_id = target_id
           AND x ~* '^[0-9a-f-]{36}$'
           AND ss.id = x::uuid;

        -- Estorno pelo saldo: devolve apenas o que ainda está baixado nesta expedição
        FOR v_rec IN
            SELECT sm.product_id,
                   SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity
                            WHEN sm.type = 'entrada' THEN -sm.quantity
                            ELSE 0 END) AS net,
                   MIN(sm.company_id::text)::uuid AS cid
              FROM public.stock_movements sm
             WHERE sm.reference_id = target_id AND sm.product_id IS NOT NULL
             GROUP BY sm.product_id
            HAVING SUM(CASE WHEN sm.type = 'saida' THEN sm.quantity
                            WHEN sm.type = 'entrada' THEN -sm.quantity
                            ELSE 0 END) > 0
        LOOP
            INSERT INTO public.stock_movements (
                product_id, company_id, type, quantity, notes, reference_id, created_by
            ) VALUES (
                v_rec.product_id, COALESCE(v_rec.cid, target_company_id), 'entrada', v_rec.net,
                'Devolução automática - ' || target_ref_name,
                target_id, target_created_by
            );
        END LOOP;
    END IF;

    IF is_cancel THEN
        DELETE FROM public.company_financial_transactions
         WHERE reference_id = target_id
           AND reference_type IN ('warehouse_expedition_payment', 'warehouse_expedition');

        DELETE FROM public.warehouse_expedition_payments
         WHERE expedition_id = target_id;

        UPDATE public.standalone_serials
           SET status = 'disponivel', expedition_id = NULL, updated_at = now()
         WHERE expedition_id = target_id AND status = 'expedido';

        UPDATE public.warehouse_expeditions
           SET baixa_estoque = FALSE
         WHERE id = target_id AND COALESCE(baixa_estoque, FALSE) = TRUE;
    END IF;

    RETURN NEW;
END;
$function$;