CREATE OR REPLACE FUNCTION public.can_access_employee_pii(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    public.is_admin(_user_id)
    OR (public.is_internal_user(_user_id) AND public.user_has_department(_user_id, 'dp'::department_type))
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_id = _company_id
      AND user_id = _user_id
      AND status = 'ativo'
      AND (role_cliente IN ('cliente_admin', 'cliente_rh') OR funcao = 'financeiro')
    )
$function$;

CREATE OR REPLACE FUNCTION public.is_company_rh(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND (funcao IN ('rh', 'financeiro') OR role_cliente = 'cliente_rh')
  )
$function$;