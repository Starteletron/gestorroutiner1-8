
-- Fix SELECT policy for stock_movements to include company_members
DROP POLICY IF EXISTS "Users can view stock movements of their company" ON public.stock_movements;
CREATE POLICY "Users can view stock movements of their company" ON public.stock_movements
FOR SELECT TO authenticated
USING (
  company_id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid())
  OR company_id IN (SELECT company_members.company_id FROM company_members WHERE company_members.user_id = auth.uid() AND company_members.status = 'ativo')
  OR is_internal_user(auth.uid())
  OR is_admin(auth.uid())
);
