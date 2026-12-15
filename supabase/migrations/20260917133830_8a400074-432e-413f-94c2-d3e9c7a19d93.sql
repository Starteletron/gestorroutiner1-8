CREATE OR REPLACE FUNCTION public.can_manage_company_financial_settings(
  _user_id uuid,
  _company_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_client_admin_of_company(_user_id, _company_id)
    OR (
      public.is_internal_user(_user_id)
      AND public.can_access_company(_user_id, _company_id)
    )
    OR EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.user_id = _user_id
        AND cm.company_id = _company_id
        AND cm.status = 'ativo'
        AND cm.modulos_escrita IS NOT NULL
        AND (
          'financeiro_configuracoes' = ANY(cm.modulos_escrita)
          OR 'financeiro' = ANY(cm.modulos_escrita)
        )
    );
$$;

REVOKE ALL ON FUNCTION public.can_manage_company_financial_settings(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_company_financial_settings(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_company_financial_settings(uuid, uuid) TO service_role;

DROP POLICY IF EXISTS "Gerenciar configuracoes financeiras da empresa"
ON public.company_financial_settings;

CREATE POLICY "Gerenciar configuracoes financeiras da empresa"
ON public.company_financial_settings
FOR ALL
TO authenticated
USING (public.can_manage_company_financial_settings(auth.uid(), company_id))
WITH CHECK (public.can_manage_company_financial_settings(auth.uid(), company_id));