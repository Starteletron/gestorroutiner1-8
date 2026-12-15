ALTER TABLE public.financial_categories
  ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_financial_categories_company_id ON public.financial_categories(company_id);

DROP POLICY IF EXISTS financial_categories_select ON public.financial_categories;
DROP POLICY IF EXISTS financial_categories_insert ON public.financial_categories;
DROP POLICY IF EXISTS financial_categories_update ON public.financial_categories;
DROP POLICY IF EXISTS financial_categories_delete ON public.financial_categories;

CREATE POLICY financial_categories_select ON public.financial_categories
FOR SELECT TO authenticated
USING (company_id IS NULL OR public.can_access_company(auth.uid(), company_id));

CREATE POLICY financial_categories_insert ON public.financial_categories
FOR INSERT TO authenticated
WITH CHECK (
  (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
  OR (company_id IS NULL AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'internal'::user_type
  ))
);

CREATE POLICY financial_categories_update ON public.financial_categories
FOR UPDATE TO authenticated
USING (
  (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
  OR (company_id IS NULL AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'internal'::user_type
  ))
)
WITH CHECK (
  (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
  OR (company_id IS NULL AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'internal'::user_type
  ))
);

CREATE POLICY financial_categories_delete ON public.financial_categories
FOR DELETE TO authenticated
USING (
  (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
  OR (company_id IS NULL AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.user_type = 'internal'::user_type
  ))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_categories TO authenticated;
GRANT ALL ON public.financial_categories TO service_role;