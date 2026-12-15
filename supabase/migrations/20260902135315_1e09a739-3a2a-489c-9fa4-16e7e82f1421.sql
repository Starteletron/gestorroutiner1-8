CREATE OR REPLACE FUNCTION public.log_standalone_serial_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_type text;
  v_notes text;
  v_pid uuid;
  v_company uuid;
  v_ref uuid;
  v_actor uuid;
  v_changes text := '';
  v_name text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_pid := OLD.product_id;
    v_company := OLD.company_id;
    v_ref := OLD.id;
    v_name := OLD.product_name;
    v_type := 'exclusao';
    v_notes := '[Controle de SN] SN ' || OLD.serial_number || ' excluído (status: ' || OLD.status || ')';
  ELSIF TG_OP = 'INSERT' THEN
    v_pid := NEW.product_id;
    v_company := NEW.company_id;
    v_ref := NEW.id;
    v_name := NEW.product_name;
    v_type := 'criacao';
    v_notes := '[Controle de SN] SN ' || NEW.serial_number || ' cadastrado (status: ' || NEW.status || ')'
      || COALESCE(' — motivo: ' || NULLIF(NEW.motivo, ''), '');
  ELSE
    v_pid := NEW.product_id;
    v_company := NEW.company_id;
    v_ref := NEW.id;
    v_name := NEW.product_name;
    v_type := 'edicao';

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      v_changes := v_changes || ' status ' || OLD.status || ' → ' || NEW.status || ';';
    END IF;
    IF NEW.motivo IS DISTINCT FROM OLD.motivo THEN
      v_changes := v_changes || ' motivo: ' || COALESCE(NEW.motivo, '—') || ';';
    END IF;
    IF NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.product_name IS DISTINCT FROM OLD.product_name THEN
      v_changes := v_changes || ' produto: ' || COALESCE(NEW.product_name, '—') || ';';
    END IF;
    IF NEW.serial_number IS DISTINCT FROM OLD.serial_number THEN
      v_changes := v_changes || ' SN alterado de ' || OLD.serial_number || ';';
    END IF;
    IF NEW.observacoes IS DISTINCT FROM OLD.observacoes THEN
      v_changes := v_changes || ' observações atualizadas;';
    END IF;
    IF NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id OR NEW.source_branch_id IS DISTINCT FROM OLD.source_branch_id THEN
      v_changes := v_changes || ' localização/filial atualizada;';
    END IF;
    IF NEW.expedition_id IS DISTINCT FROM OLD.expedition_id THEN
      v_changes := v_changes || ' vínculo de expedição atualizado;';
    END IF;
    IF NEW.anexos IS DISTINCT FROM OLD.anexos THEN
      v_changes := v_changes || ' anexos atualizados;';
    END IF;

    IF v_changes = '' THEN
      RETURN NEW;
    END IF;

    v_notes := '[Controle de SN] SN ' || NEW.serial_number || ':' || rtrim(v_changes, ';');
  END IF;

  -- Resolve produto real do estoque; product_id pode apontar para um MODELO
  IF v_pid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_pid) THEN
    v_pid := NULL;
  END IF;

  IF v_pid IS NULL AND v_company IS NOT NULL AND NULLIF(btrim(COALESCE(v_name, '')), '') IS NOT NULL THEN
    SELECT p.id INTO v_pid
    FROM public.products p
    WHERE p.company_id = v_company
      AND (p.name ILIKE btrim(v_name) OR p.sku ILIKE btrim(v_name))
    LIMIT 1;
  END IF;

  IF v_pid IS NULL THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  BEGIN
    v_actor := auth.uid();
  EXCEPTION WHEN OTHERS THEN
    v_actor := NULL;
  END;

  IF v_actor IS NULL THEN
    v_actor := CASE WHEN TG_OP = 'DELETE' THEN OLD.created_by ELSE NEW.created_by END;
  END IF;

  BEGIN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, notes, reference_id, created_by)
    VALUES (v_company, v_pid, v_type, 0, v_notes, v_ref, v_actor);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$function$;