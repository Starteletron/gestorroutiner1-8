-- Allow internal users without tenant_id to view companies they are responsible for
-- This handles legacy internal users that aren't bound to a specific office tenant.
DROP POLICY IF EXISTS "Internal users can view tenant companies" ON public.companies;

CREATE POLICY "Internal users can view tenant companies"
ON public.companies
FOR SELECT
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), id)
  AND (
    -- User has no tenant: allow (legacy/standalone internal users)
    (SELECT tenant_id FROM profiles WHERE id = auth.uid()) IS NULL
    -- OR user's tenant matches the company's tenant
    OR tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), id)
  AND (
    (SELECT tenant_id FROM profiles WHERE id = auth.uid()) IS NULL
    OR tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);