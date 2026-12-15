CREATE POLICY "Internal users can manage all products"
ON public.products
FOR ALL
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));