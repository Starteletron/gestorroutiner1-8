-- Allow authenticated users (including client portal users without tenant_id set)
-- to read tax_catalog rows that are actually used by companies they can access.
-- This prevents the client Taxes UI from losing tabs due to tax_catalog being filtered by RLS.

ALTER TABLE public.tax_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view tax catalog used by accessible companies" ON public.tax_catalog;

CREATE POLICY "Users can view tax catalog used by accessible companies"
ON public.tax_catalog
FOR SELECT
TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.company_taxes ct
    WHERE ct.tax_id = tax_catalog.id
      AND public.can_access_company(auth.uid(), ct.company_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.company_tax_documents td
    WHERE td.tax_id = tax_catalog.id
      AND public.can_access_company(auth.uid(), td.company_id)
  )
);
