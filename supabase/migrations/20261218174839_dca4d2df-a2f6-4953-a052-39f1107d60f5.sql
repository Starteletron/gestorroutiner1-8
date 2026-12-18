DROP POLICY IF EXISTS "Anyone can view product images" ON public.product_images;

CREATE POLICY "Product images follow product visibility"
ON public.product_images
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = product_images.product_id
  )
);