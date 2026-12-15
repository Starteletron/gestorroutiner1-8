CREATE OR REPLACE FUNCTION public.log_standalone_serial_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type text;
  v_notes text;
  v_pid uuid;
  v_company uuid;
  v_ref uuid;
  v_actor uuid;
  v_changes text := '';
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_pid := OLD.product_id;
    v_company := OLD.company_id;
    v_ref := OLD.id;
    v_type := 'exclusao';
    v_notes := '[Controle de SN] SN ' || OLD.serial_number || ' excluído (status: ' || OLD.status || ')';
  ELSIF TG_OP = 'INSERT' THEN
    v_pid := NEW.product_id;
    v_company := NEW.company_id;
    v_ref := NEW.id;
    v_type := 'criacao';
    v_notes := '[Controle de SN] SN ' || NEW.serial_number || ' cadastrado (status: ' || NEW.status || ')'
      || COALESCE(' — motivo: ' || NULLIF(NEW.motivo, ''), '');
  ELSE
    v_pid := NEW.product_id;
    v_company := NEW.company_id;
    v_ref := NEW.id;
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

  INSERT INTO public.stock_movements (company_id, product_id, type, quantity, notes, reference_id, created_by)
  VALUES (v_company, v_pid, v_type, 0, v_notes, v_ref, v_actor);

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_standalone_serial_movement ON public.standalone_serials;

CREATE TRIGGER trg_log_standalone_serial_movement
AFTER INSERT OR UPDATE OR DELETE ON public.standalone_serials
FOR EACH ROW EXECUTE FUNCTION public.log_standalone_serial_movement();