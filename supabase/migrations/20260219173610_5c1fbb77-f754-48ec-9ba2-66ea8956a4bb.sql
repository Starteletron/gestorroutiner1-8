
-- Drop and recreate INSERT policy for sales to include company_members
DROP POLICY IF EXISTS "Client users can insert sales" ON public.sales;
CREATE POLICY "Client users can insert sales" ON public.sales
FOR INSERT TO authenticated
WITH CHECK (
  (
    company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
    OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
  AND (
    has_role(auth.uid(), 'cliente_admin'::app_role)
    OR has_role(auth.uid(), 'cliente_pdv'::app_role)
  )
);

-- Drop and recreate INSERT policy for sale_items to include company_members
DROP POLICY IF EXISTS "Client users can insert sale items" ON public.sale_items;
CREATE POLICY "Client users can insert sale items" ON public.sale_items
FOR INSERT TO authenticated
WITH CHECK (
  sale_id IN (
    SELECT sales.id FROM sales
    WHERE sales.company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
       OR sales.company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  )
);
