DROP POLICY IF EXISTS "View customers access policy" ON public.pdv_customers;

CREATE POLICY "Company members can view customers"
ON public.pdv_customers
FOR SELECT
TO authenticated
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.company_id = pdv_customers.company_id
      AND cm.status = 'ativo'
  )
  OR EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid()
      AND cr.company_id = pdv_customers.company_id
  )
);