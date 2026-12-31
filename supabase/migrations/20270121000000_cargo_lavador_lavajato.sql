-- Cargo "Lavador" no RH integrado ao Lava-Jato
-- 1) Mantém is_seller = true automaticamente para colaboradores com cargo Lavador/Vendedor
CREATE OR REPLACE FUNCTION public.sync_employee_seller_from_cargo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.cargo IS NOT NULL AND (
       lower(trim(NEW.cargo)) = 'lavador'
       OR lower(NEW.cargo) LIKE '%lavador%'
       OR lower(trim(NEW.cargo)) = 'vendedor'
       OR lower(trim(NEW.cargo)) = 'funcionario_pdv'
     ) THEN
    NEW.is_seller := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_employee_seller_from_cargo ON public.employees;
CREATE TRIGGER sync_employee_seller_from_cargo
BEFORE INSERT OR UPDATE OF cargo, is_seller ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.sync_employee_seller_from_cargo();

-- 2) RPC de lavadores considera também o cargo (além de is_seller)
CREATE OR REPLACE FUNCTION private.list_lavajato_washers(p_company_id uuid)
RETURNS TABLE(id uuid, nome character varying, commission_percent numeric)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT e.id, e.nome, e.commission_percent
  FROM public.employees e
  WHERE e.company_id = p_company_id
    AND e.status = 'ativo'
    AND (e.is_seller = true OR e.cargo = 'lavador' OR e.cargo ILIKE '%lavador%')
    AND auth.uid() IS NOT NULL
    AND public.can_access_company(auth.uid(), p_company_id)
  ORDER BY e.nome;
$$;

-- 3) Guard do responsável por adicionais aceita cargo Lavador
CREATE OR REPLACE FUNCTION public.lavajato_addon_executor_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE wname text;
BEGIN
  IF NEW.tipo IS DISTINCT FROM 'adicional' OR NEW.executor_employee_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' OR NEW.executor_employee_id IS DISTINCT FROM OLD.executor_employee_id THEN
    SELECT e.nome INTO wname FROM public.employees e
     WHERE e.id = NEW.executor_employee_id AND e.company_id = NEW.company_id
       AND e.status = 'ativo'
       AND (e.is_seller = true OR e.cargo ILIKE '%lavador%');
    IF wname IS NULL THEN
      RAISE EXCEPTION 'Selecione um funcionário ativo desta empresa para o adicional "%".', NEW.nome;
    END IF;
    NEW.executor_name := wname;
  END IF;
  RETURN NEW;
END;
$$;

-- 4) Atualiza colaboradores já cadastrados como lavador (ex.: Lucas Laune)
UPDATE public.employees
SET cargo = 'lavador', is_seller = true
WHERE id = 'ceb62390-f9bb-4bf5-a987-55264346f288';

UPDATE public.employees
SET is_seller = true
WHERE cargo ILIKE '%lavador%' AND coalesce(is_seller, false) = false;
