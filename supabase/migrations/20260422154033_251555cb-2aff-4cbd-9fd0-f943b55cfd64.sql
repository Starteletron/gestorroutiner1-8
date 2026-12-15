-- Fix recursion in profiles table policies
DROP POLICY IF EXISTS "profiles_internal_responsible" ON public.profiles;
CREATE POLICY "profiles_internal_responsible" ON public.profiles
FOR SELECT
USING (
  is_super_admin(auth.uid()) OR (
    is_internal_user(auth.uid()) AND 
    (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())) AND (
      user_type = 'internal' OR 
      company_id IN (SELECT cr.company_id FROM company_responsibles cr WHERE cr.user_id = auth.uid()) OR
      (user_type = 'external' AND (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())))
    )
  )
);

-- Fix recursion in companies table policies
DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;
CREATE POLICY "Internal users can view tenant companies" ON public.companies
FOR SELECT
USING (
  is_internal_user(auth.uid()) AND 
  (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
);

DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;
CREATE POLICY "Internal users can update tenant companies" ON public.companies
FOR UPDATE
USING (
  is_internal_user(auth.uid()) AND 
  is_responsible_for_company(auth.uid(), id) AND 
  (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
)
WITH CHECK (
  is_internal_user(auth.uid()) AND 
  is_responsible_for_company(auth.uid(), id) AND 
  (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
);

DROP POLICY IF EXISTS "Tenant admins can manage their companies" ON public.companies;
CREATE POLICY "Tenant admins can manage their companies" ON public.companies
FOR ALL
USING (
  is_super_admin(auth.uid()) OR (
    is_admin(auth.uid()) AND 
    (tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid()))
  )
);
