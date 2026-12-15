CREATE OR REPLACE FUNCTION public.can_access_company_financials(p_user_id uuid, p_company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    public.is_admin(p_user_id)
    OR public.is_internal_user(p_user_id)
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_id = p_company_id
      AND user_id = p_user_id
      AND status = 'ativo'
      AND (
        role_cliente IN ('cliente_admin', 'cliente_financeiro')
        OR funcao = 'rh'
        -- Permissão granular: se o usuário tiver acesso ao módulo de produção financeira
        OR 'financeiro_producao' = ANY(modulos_cliente)
      )
    )
$function$;
