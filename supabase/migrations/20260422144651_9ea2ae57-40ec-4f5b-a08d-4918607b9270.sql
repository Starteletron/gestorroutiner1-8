-- Update RLS for companies table to allow all internal users of the same tenant to see all companies
DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;
CREATE POLICY "Internal users can view tenant companies" 
ON public.companies 
FOR SELECT 
USING (
  is_internal_user(auth.uid()) 
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);

-- Ensure admins can manage everything in their tenant (already exists but reaffirming)
DROP POLICY IF EXISTS "Tenant admins can manage their companies" ON public.companies;
CREATE POLICY "Tenant admins can manage their companies" 
ON public.companies 
FOR ALL 
USING (
  is_super_admin(auth.uid()) 
  OR (
    is_admin(auth.uid()) 
    AND (
      tenant_id IS NULL 
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
  )
);

-- Fix data leak in profiles RLS for internal users
DROP POLICY IF EXISTS "profiles_internal_responsible" ON public.profiles;
CREATE POLICY "profiles_internal_responsible" 
ON public.profiles 
FOR SELECT 
USING (
  is_super_admin(auth.uid()) 
  OR (
    is_internal_user(auth.uid()) 
    AND (
      tenant_id IS NULL 
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
    AND (
      user_type = 'internal'::user_type
      OR company_id IN (SELECT cr.company_id FROM public.company_responsibles cr WHERE cr.user_id = auth.uid())
      -- Also allow seeing clients of the same tenant
      OR (
        user_type = 'external'::user_type 
        AND (
          tenant_id IS NULL 
          OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
        )
      )
    )
  )
);
