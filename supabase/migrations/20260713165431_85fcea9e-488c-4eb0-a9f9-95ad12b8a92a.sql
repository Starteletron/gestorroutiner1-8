-- Allow matrix/branch group members to create and maintain purchases generated for filial companies
DROP POLICY IF EXISTS "Company members can insert purchases" ON public.purchases;
CREATE POLICY "Company group members can insert purchases"
ON public.purchases
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can update purchases for receiving" ON public.purchases;
CREATE POLICY "Company group members can update purchases"
ON public.purchases
FOR UPDATE
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
)
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can delete purchases" ON public.purchases;
CREATE POLICY "Company group members can delete purchases"
ON public.purchases
FOR DELETE
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

-- The analyzer inserts purchase items immediately after creating the purchase.
DROP POLICY IF EXISTS "Company group members can insert purchase items" ON public.purchase_items;
CREATE POLICY "Company group members can insert purchase items"
ON public.purchase_items
FOR INSERT
TO authenticated
WITH CHECK (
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

-- The analyzer records an initial status history entry after saving items.
DROP POLICY IF EXISTS "Members can insert purchase status history" ON public.purchase_status_history;
CREATE POLICY "Company group members can insert purchase status history"
ON public.purchase_status_history
FOR INSERT
TO authenticated
WITH CHECK (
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