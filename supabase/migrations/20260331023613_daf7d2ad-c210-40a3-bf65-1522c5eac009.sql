ALTER POLICY "Company members can update purchase items for receiving"
ON public.purchase_items
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND public.can_access_company(auth.uid(), p.company_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND public.can_access_company(auth.uid(), p.company_id)
  )
);

ALTER POLICY "Company members can update purchases for receiving"
ON public.purchases
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));