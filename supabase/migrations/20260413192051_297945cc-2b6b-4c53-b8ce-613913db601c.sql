-- Restrict SELECT on office_settings to hide API keys from non-admin users
DROP POLICY IF EXISTS "Tenant users can view office settings" ON public.office_settings;

CREATE POLICY "Tenant users can view office settings"
ON public.office_settings FOR SELECT
USING (
  (
    public.is_super_admin(auth.uid())
    OR public.is_admin(auth.uid())
  )
  AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
    AND key NOT LIKE '%api_key%'
  )
);