-- Allow internal users to insert/update/delete pdv_customers
CREATE POLICY "Internal users can manage all pdv_customers"
ON public.pdv_customers
FOR ALL
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));