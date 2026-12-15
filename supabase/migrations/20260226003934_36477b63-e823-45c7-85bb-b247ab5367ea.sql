
-- Fix the permissive policy: split into SELECT (public) and INSERT/UPDATE/DELETE (authenticated)
DROP POLICY "Internal users can manage product images" ON public.product_images;
DROP POLICY "Public can view product images" ON public.product_images;

-- Public read
CREATE POLICY "Anyone can view product images"
  ON public.product_images FOR SELECT
  USING (true);

-- Authenticated users can insert for their companies
CREATE POLICY "Authenticated users can insert product images"
  ON public.product_images FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- Authenticated users can update their company images
CREATE POLICY "Authenticated users can update product images"
  ON public.product_images FOR UPDATE
  USING (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );

-- Authenticated users can delete their company images
CREATE POLICY "Authenticated users can delete product images"
  ON public.product_images FOR DELETE
  USING (
    public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.user_id = auth.uid()
        AND company_members.company_id = product_images.company_id
        AND company_members.status = 'ativo'
    )
  );
