
DROP POLICY IF EXISTS "Admins can manage fiscal settings" ON public.fiscal_settings;
DROP POLICY IF EXISTS "Admins can view fiscal settings" ON public.fiscal_settings;

CREATE POLICY "Tenant members can view fiscal settings"
ON public.fiscal_settings FOR SELECT
TO authenticated
USING (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Tenant members can insert fiscal settings"
ON public.fiscal_settings FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Tenant members can update fiscal settings"
ON public.fiscal_settings FOR UPDATE
TO authenticated
USING (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
)
WITH CHECK (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Admins can delete fiscal settings"
ON public.fiscal_settings FOR DELETE
TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
