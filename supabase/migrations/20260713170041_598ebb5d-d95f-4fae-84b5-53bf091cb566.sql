-- The analyzer creates a purchase with .insert(...).select().single().
-- Returning the inserted row also requires a matching read policy.
DROP POLICY IF EXISTS "Company group members can view purchases" ON public.purchases;
CREATE POLICY "Company group members can view purchases"
ON public.purchases
FOR SELECT
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

-- Keep related reads aligned with the same matrix/branch group logic.
DROP POLICY IF EXISTS "Company group members can view purchase items" ON public.purchase_items;
CREATE POLICY "Company group members can view purchase items"
ON public.purchase_items
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);

DROP POLICY IF EXISTS "Company group members can view purchase status history" ON public.purchase_status_history;
CREATE POLICY "Company group members can view purchase status history"
ON public.purchase_status_history
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);