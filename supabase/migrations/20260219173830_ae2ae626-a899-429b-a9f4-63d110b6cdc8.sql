
-- Add INSERT policy for stock_movements allowing PDV employees
CREATE POLICY "PDV users can insert stock movements"
ON public.stock_movements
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
