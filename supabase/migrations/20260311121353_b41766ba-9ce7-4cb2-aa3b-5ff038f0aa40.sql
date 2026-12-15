CREATE POLICY "Public can view kit instances of active stores"
ON public.kit_instances
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM company_store_config
    WHERE company_store_config.company_id = kit_instances.company_id
    AND company_store_config.ativo = true
  )
);