-- Allow socio_admin to see profiles in their tenant OR profiles without tenant (legacy)
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_view_all ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;

CREATE POLICY "Admins can view all profiles" ON public.profiles
FOR SELECT
USING (
  is_super_admin(auth.uid())
  OR (is_admin(auth.uid()) AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())))
);

CREATE POLICY "Admins can update all profiles" ON public.profiles
FOR UPDATE
USING (
  is_super_admin(auth.uid())
  OR (is_admin(auth.uid()) AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())))
);

-- Same for the internal responsible policy
DROP POLICY IF EXISTS profiles_internal_responsible ON public.profiles;
CREATE POLICY profiles_internal_responsible ON public.profiles
FOR SELECT
USING (
  is_super_admin(auth.uid())
  OR (
    is_internal_user(auth.uid())
    AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
    AND (
      user_type = 'internal'::user_type
      OR company_id IN (SELECT cr.company_id FROM company_responsibles cr WHERE cr.user_id = auth.uid())
    )
  )
);