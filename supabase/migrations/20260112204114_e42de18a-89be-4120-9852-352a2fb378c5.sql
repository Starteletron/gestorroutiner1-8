-- Allow clients linked to a company (and internal staff) to view company installments
ALTER TABLE public.company_installments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Drop if a previous policy with same name exists (safe re-run)
  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'company_installments'
      AND policyname = 'client_can_view_company_installments'
  ) THEN
    EXECUTE 'DROP POLICY "client_can_view_company_installments" ON public.company_installments';
  END IF;
END $$;

CREATE POLICY "client_can_view_company_installments"
ON public.company_installments
FOR SELECT
USING (
  -- External client users linked to the company
  EXISTS (
    SELECT 1
    FROM public.company_members cm
    WHERE cm.company_id = company_installments.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
  OR
  -- Internal staff/admin access
  public.is_internal_user(auth.uid())
  OR
  public.is_admin(auth.uid())
  OR
  EXISTS (
    SELECT 1
    FROM public.company_responsibles cr
    WHERE cr.company_id = company_installments.company_id
      AND cr.user_id = auth.uid()
  )
);

-- Ensure RLS is enforced even for table owners (recommended)
ALTER TABLE public.company_installments FORCE ROW LEVEL SECURITY;