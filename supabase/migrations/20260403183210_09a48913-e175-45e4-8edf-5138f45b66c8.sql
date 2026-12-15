CREATE POLICY "Members can delete stock movements"
ON public.stock_movements
FOR DELETE
TO authenticated
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR is_member_of_company_or_parent(auth.uid(), company_id)
);