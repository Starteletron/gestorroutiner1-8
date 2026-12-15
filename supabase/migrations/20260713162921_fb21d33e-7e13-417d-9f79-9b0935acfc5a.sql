CREATE POLICY "Company members can insert purchases"
ON public.purchases
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));