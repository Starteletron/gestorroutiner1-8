-- Tighten cross-tenant access for internal users/admins

-- Helper: read current user's tenant_id without RLS recursion
CREATE OR REPLACE FUNCTION public.get_user_tenant_id(_user_id uuid DEFAULT auth.uid())
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id
  FROM public.profiles
  WHERE id = _user_id
  LIMIT 1;
$$;

-- PROFILES: tenant admins (socio_admin) should only see/update profiles in their own tenant.
-- Super admin keeps global visibility.
ALTER POLICY "Admins can view all profiles"
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
);

ALTER POLICY "Admins can update all profiles"
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
);

ALTER POLICY profiles_admin_view_all
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  )
);

-- This policy previously allowed ANY internal user to read ALL internal profiles.
-- Now it is scoped to the same tenant.
ALTER POLICY profiles_internal_responsible
ON public.profiles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
    AND (
      user_type = 'internal'::user_type
      OR company_id IN (
        SELECT cr.company_id
        FROM public.company_responsibles cr
        WHERE cr.user_id = auth.uid()
      )
    )
  )
);

-- USER_ROLES: tenant admins should not be able to read/manage roles cross-tenant.
ALTER POLICY "Admins can view all roles"
ON public.user_roles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND public.get_user_tenant_id(user_id) = public.get_user_tenant_id(auth.uid())
  )
);

ALTER POLICY "Admins can manage roles"
ON public.user_roles
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND public.get_user_tenant_id(user_id) = public.get_user_tenant_id(auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND public.get_user_tenant_id(user_id) = public.get_user_tenant_id(auth.uid())
  )
);