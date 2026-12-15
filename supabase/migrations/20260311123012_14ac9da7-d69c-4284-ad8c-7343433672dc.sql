CREATE POLICY "Public can view kit items of active stores"
ON public.product_kit_items
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM product_kits pk
    JOIN company_store_config csc ON csc.company_id = pk.company_id AND csc.ativo = true
    WHERE pk.id = product_kit_items.kit_id AND pk.active = true
  )
);