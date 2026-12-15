
-- FIX: store_orders - restrict anonymous INSERT to require valid active store
DROP POLICY IF EXISTS "Anyone can insert store orders" ON public.store_orders;
CREATE POLICY "Store orders insert with valid store"
ON public.store_orders FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_store_config csc
    WHERE csc.company_id = store_orders.company_id
    AND csc.ativo = true
  )
);
