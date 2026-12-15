
-- 1) Audit table
CREATE TABLE IF NOT EXISTS public.kit_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  kit_id uuid REFERENCES public.product_kits(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('desmontar','substituir')),
  removed_serial_id uuid,
  removed_serial_number text,
  added_serial_id uuid,
  added_serial_number text,
  product_id uuid,
  reason text NOT NULL DEFAULT 'Venda em Unidade',
  reference_table text,
  reference_id uuid,
  performed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.kit_change_history TO authenticated;
GRANT ALL ON public.kit_change_history TO service_role;

ALTER TABLE public.kit_change_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view kit change history"
  ON public.kit_change_history FOR SELECT
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id)
         OR public.is_admin(auth.uid())
         OR public.is_internal_user(auth.uid()));

CREATE INDEX IF NOT EXISTS kit_change_history_company_idx ON public.kit_change_history(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS kit_change_history_ref_idx ON public.kit_change_history(reference_table, reference_id);

-- 2) Columns on separation/expedition items
ALTER TABLE public.warehouse_separation_items
  ADD COLUMN IF NOT EXISTS kit_action text CHECK (kit_action IN ('desmontar','substituir')),
  ADD COLUMN IF NOT EXISTS source_kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kit_replacement_serial_id uuid REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL;

ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS kit_action text CHECK (kit_action IN ('desmontar','substituir')),
  ADD COLUMN IF NOT EXISTS source_kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kit_replacement_serial_id uuid REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

-- 3) Helper: process a single item's kit_action
CREATE OR REPLACE FUNCTION public._apply_kit_action_for_item(
  p_company_id uuid,
  p_source_kit_instance_id uuid,
  p_kit_action text,
  p_serial_id uuid,
  p_replacement_serial_id uuid,
  p_product_id uuid,
  p_reference_table text,
  p_reference_id uuid,
  p_performed_by uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kit_id uuid;
  v_removed_sn text;
  v_added_sn text;
  v_comp RECORD;
BEGIN
  IF p_kit_action IS NULL OR p_source_kit_instance_id IS NULL THEN
    RETURN;
  END IF;

  SELECT kit_id INTO v_kit_id FROM public.kit_instances WHERE id = p_source_kit_instance_id;
  SELECT serial_number INTO v_removed_sn FROM public.product_serial_numbers WHERE id = p_serial_id;

  IF p_kit_action = 'substituir' AND p_replacement_serial_id IS NOT NULL THEN
    SELECT serial_number INTO v_added_sn FROM public.product_serial_numbers WHERE id = p_replacement_serial_id;

    -- swap: replacement enters kit, original leaves
    UPDATE public.kit_instance_serials
      SET serial_number_id = p_replacement_serial_id
      WHERE kit_instance_id = p_source_kit_instance_id
        AND serial_number_id = p_serial_id;

    UPDATE public.product_serial_numbers SET status = 'em_kit', updated_at = now()
      WHERE id = p_replacement_serial_id;
    -- original SN status will be set to 'vendido' by the existing expedition logic

    INSERT INTO public.kit_change_history
      (company_id, kit_instance_id, kit_id, action, removed_serial_id, removed_serial_number,
       added_serial_id, added_serial_number, product_id, reason, reference_table, reference_id, performed_by)
    VALUES
      (p_company_id, p_source_kit_instance_id, v_kit_id, 'substituir', p_serial_id, v_removed_sn,
       p_replacement_serial_id, v_added_sn, p_product_id, 'Venda em Unidade', p_reference_table, p_reference_id, p_performed_by);

  ELSIF p_kit_action = 'desmontar' THEN
    -- Release all other components of the kit back to 'disponivel'
    FOR v_comp IN
      SELECT serial_number_id FROM public.kit_instance_serials
      WHERE kit_instance_id = p_source_kit_instance_id
        AND serial_number_id <> p_serial_id
    LOOP
      UPDATE public.product_serial_numbers
        SET status = 'disponivel', updated_at = now()
        WHERE id = v_comp.serial_number_id;
    END LOOP;

    -- Remove components and mark instance as desmontado
    DELETE FROM public.kit_instance_serials WHERE kit_instance_id = p_source_kit_instance_id;
    UPDATE public.kit_instances
      SET status = 'desmontado', updated_at = now()
      WHERE id = p_source_kit_instance_id;

    INSERT INTO public.kit_change_history
      (company_id, kit_instance_id, kit_id, action, removed_serial_id, removed_serial_number,
       product_id, reason, reference_table, reference_id, performed_by)
    VALUES
      (p_company_id, p_source_kit_instance_id, v_kit_id, 'desmontar', p_serial_id, v_removed_sn,
       p_product_id, 'Venda em Unidade', p_reference_table, p_reference_id, p_performed_by);
  END IF;
END;
$$;

-- 4) Update v3 trigger to apply kit_action when expediting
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
    should_process BOOLEAN := FALSE;
    should_reverse BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_ref_table := 'warehouse_expeditions';
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id; target_company_id := NEW.company_id; target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_reverse := TRUE;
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
        SELECT status, company_id, created_by, numero_nota
          INTO target_status, target_company_id, target_created_by, target_ref_name
          FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        IF target_status IN ('expedido', 'concluido') THEN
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
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id,
                   i.kit_action, i.source_kit_instance_id, i.kit_replacement_serial_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       expedition_id as parent_id
                FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       separation_id as parent_id
                FROM public.warehouse_separation_items
            ) i
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
                v_sn UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);

                -- Apply kit action FIRST (so SN frees up before being marked vendido)
                IF item.kit_action IS NOT NULL AND item.source_kit_instance_id IS NOT NULL
                   AND item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids,1) > 0 THEN
                    v_sn := item.serial_number_ids[1];
                    PERFORM public._apply_kit_action_for_item(
                      final_company_id, item.source_kit_instance_id, item.kit_action,
                      v_sn, item.kit_replacement_serial_id, item.product_id,
                      target_ref_table, target_id, target_created_by
                    );
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements
                    WHERE reference_id = target_id
                    AND product_id = item.product_id
                    AND type = 'saida'
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                            'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    IF should_reverse THEN
        FOR item IN
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM public.warehouse_expedition_items i
            WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements
                    WHERE reference_id = target_id
                    AND product_id = item.product_id
                    AND type = 'entrada'
                    AND notes LIKE '%Reversão Item ID: ' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'entrada', item.quantity, target_id, target_created_by,
                            target_ref_name || ' - Reversão Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'disponivel', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status = 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;
