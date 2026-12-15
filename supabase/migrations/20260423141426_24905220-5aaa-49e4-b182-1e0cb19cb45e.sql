-- Allow anyone to view active store configurations
CREATE POLICY "Public can view active store configurations"
ON public.company_store_config
FOR SELECT
USING (ativo = true);

-- Allow anyone to view product categories for active stores
CREATE POLICY "Public can view categories of active stores"
ON public.product_categories
FOR SELECT
USING (EXISTS (
    SELECT 1 FROM public.company_store_config
    WHERE company_store_config.company_id = product_categories.company_id
    AND company_store_config.ativo = true
));
