DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;

CREATE POLICY "Internal users can view tenant companies"
ON public.companies
FOR SELECT
USING (
  is_super_admin(auth.uid())
  OR is_admin(auth.uid())
  OR (
    is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = get_user_tenant_id(auth.uid())))
    AND is_responsible_for_company(auth.uid(), id)
  )
);