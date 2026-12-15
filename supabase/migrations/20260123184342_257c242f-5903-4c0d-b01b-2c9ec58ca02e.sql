-- Fix cross-tenant leakage: make company access tenant-aware

CREATE OR REPLACE FUNCTION public.can_access_company(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH u AS (
    SELECT id, tenant_id, user_type, company_id
    FROM public.profiles
    WHERE id = _user_id
  ), c AS (
    SELECT id, tenant_id
    FROM public.companies
    WHERE id = _company_id
  )
  SELECT
    -- Global access only for super admin
    public.is_super_admin(_user_id)
    OR (
      -- Internal (office) access is always tenant-scoped
      EXISTS (
        SELECT 1
        FROM u, c
        WHERE u.user_type = 'internal'
          AND u.tenant_id IS NOT NULL
          AND c.tenant_id = u.tenant_id
          AND (
            public.is_admin(_user_id)
            OR public.is_responsible_for_company(_user_id, _company_id)
          )
      )
    )
    OR (
      -- External users: only their own company (and tenant-matching when both sides have tenant_id)
      EXISTS (
        SELECT 1
        FROM u, c
        WHERE (
          public.is_company_member(_user_id, _company_id)
          OR u.company_id = _company_id
        )
        AND (
          u.tenant_id IS NULL
          OR c.tenant_id IS NULL
          OR c.tenant_id = u.tenant_id
        )
      )
    );
$function$;

-- Tighten tenant-based policies: never allow tenant_id IS NULL as a fallback
ALTER POLICY "Tenant admins can manage their companies"
ON public.companies
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
  )
);

ALTER POLICY "Internal users can view tenant companies"
ON public.companies
USING (
  public.is_internal_user(auth.uid())
  AND public.is_responsible_for_company(auth.uid(), id)
  AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
);

ALTER POLICY "Internal users can update tenant companies"
ON public.companies
USING (
  public.is_internal_user(auth.uid())
  AND public.is_responsible_for_company(auth.uid(), id)
  AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
)
WITH CHECK (
  public.is_internal_user(auth.uid())
  AND public.is_responsible_for_company(auth.uid(), id)
  AND tenant_id = (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
);

-- Ensure the external-company policy cannot be used as a bypass by internal users
ALTER POLICY "Validated external users can view their company"
ON public.companies
USING (
  NOT public.is_internal_user(auth.uid())
  AND public.can_access_company(auth.uid(), id)
);
