-- Add DELETE policy for purchase_items so company members can delete items
CREATE POLICY "Company members can delete purchase items"
ON public.purchase_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM purchases p
    WHERE p.id = purchase_items.purchase_id
    AND public.can_access_company(auth.uid(), p.company_id)
  )
);

-- Add DELETE policy for purchase_status_history so company members can delete history
CREATE POLICY "Members can delete purchase status history"
ON public.purchase_status_history
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM purchases p
    WHERE p.id = purchase_status_history.purchase_id
    AND public.can_access_company(auth.uid(), p.company_id)
  )
);

-- Add DELETE policy for purchases so company members can delete purchases
CREATE POLICY "Company members can delete purchases"
ON public.purchases
FOR DELETE TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
);