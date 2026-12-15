DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = public.get_user_tenant_id(auth.uid())))
    AND (
      public.is_responsible_for_company(auth.uid(), id)
      OR public.user_has_department(auth.uid(), 'fiscal'::department_type)
      OR public.user_has_department(auth.uid(), 'contabil'::department_type)
    )
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = public.get_user_tenant_id(auth.uid())))
    AND (
      public.is_responsible_for_company(auth.uid(), id)
      OR public.user_has_department(auth.uid(), 'fiscal'::department_type)
      OR public.user_has_department(auth.uid(), 'contabil'::department_type)
    )
  )
);