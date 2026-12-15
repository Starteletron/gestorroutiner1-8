-- Allow authenticated users (including clients) to view tax catalog
-- Tax catalog is reference data and should be readable by all authenticated users
CREATE POLICY "Authenticated users can view tax_catalog"
ON public.tax_catalog
FOR SELECT
USING (auth.uid() IS NOT NULL);