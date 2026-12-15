
DROP POLICY IF EXISTS "Company members can update purchase items for receiving" ON public.purchase_items;
DROP POLICY IF EXISTS "Company members can delete purchase items" ON public.purchase_items;

CREATE POLICY "Company group members can update purchase items"
ON public.purchase_items
FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
));

CREATE POLICY "Company group members can delete purchase items"
ON public.purchase_items
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
));
