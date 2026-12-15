CREATE POLICY "Public can view kits of active stores"
ON public.product_kits
FOR SELECT
TO anon, authenticated
USING (
  active = true AND EXISTS (
    SELECT 1 FROM company_store_config
    WHERE company_store_config.company_id = product_kits.company_id
    AND company_store_config.ativo = true
  )
);