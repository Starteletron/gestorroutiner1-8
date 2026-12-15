DROP POLICY IF EXISTS "Public can view food products of active stores" ON public.products;
CREATE POLICY "Public can view food products of active stores"
ON public.products
FOR SELECT
USING (
  active = true
  AND food_visivel = true
  AND EXISTS (
    SELECT 1
    FROM public.food_stores fs
    WHERE fs.company_id = products.company_id
      AND fs.ativo = true
  )
);