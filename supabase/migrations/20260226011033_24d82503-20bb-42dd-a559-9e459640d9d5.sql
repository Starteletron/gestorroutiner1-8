
-- Add image_url to product_kits
ALTER TABLE public.product_kits ADD COLUMN image_url TEXT;

-- Create kit_images table for extra photos
CREATE TABLE public.kit_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kit_id UUID NOT NULL REFERENCES public.product_kits(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.kit_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view kit images" ON public.kit_images FOR SELECT USING (true);

CREATE POLICY "Authenticated users can manage kit images" ON public.kit_images 
  FOR ALL USING (
    auth.uid() IS NOT NULL AND (
      public.is_internal_user(auth.uid()) 
      OR EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid() AND company_id = kit_images.company_id AND status = 'ativo')
    )
  );
