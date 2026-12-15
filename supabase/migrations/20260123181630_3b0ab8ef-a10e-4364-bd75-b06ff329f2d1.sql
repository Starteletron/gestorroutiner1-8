-- Add tenant_id to companies table for multi-tenancy isolation
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_companies_tenant_id ON public.companies(tenant_id);

-- Drop old admin policy that gives access to ALL companies
DROP POLICY IF EXISTS "Admins have full company access" ON public.companies;

-- Create new tenant-aware admin policy
CREATE POLICY "Tenant admins can manage their companies"
ON public.companies
FOR ALL
USING (
  -- Super admin can see everything
  public.is_super_admin(auth.uid())
  OR
  -- Regular admins can only see companies from their tenant
  (
    public.is_admin(auth.uid()) 
    AND (
      tenant_id IS NULL -- Legacy data without tenant
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR
  (
    public.is_admin(auth.uid()) 
    AND (
      tenant_id IS NULL 
      OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
    )
  )
);

-- Update internal users policy to be tenant-aware
DROP POLICY IF EXISTS "Internal users can view assigned companies" ON public.companies;
DROP POLICY IF EXISTS "Internal users can update assigned companies" ON public.companies;

CREATE POLICY "Internal users can view tenant companies"
ON public.companies
FOR SELECT
USING (
  public.is_internal_user(auth.uid()) 
  AND public.is_responsible_for_company(auth.uid(), id)
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  public.is_internal_user(auth.uid()) 
  AND public.is_responsible_for_company(auth.uid(), id)
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  public.is_internal_user(auth.uid()) 
  AND public.is_responsible_for_company(auth.uid(), id)
  AND (
    tenant_id IS NULL 
    OR tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);