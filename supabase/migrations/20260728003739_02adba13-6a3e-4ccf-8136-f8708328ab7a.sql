
DROP POLICY IF EXISTS "Authenticated can list avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can list damage photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can list office assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can list product images" ON storage.objects;
DROP POLICY IF EXISTS "Partner logos are publicly accessible" ON storage.objects;

DROP POLICY IF EXISTS "food_orders public insert" ON public.food_orders;
CREATE POLICY "food_orders public insert" ON public.food_orders FOR INSERT
WITH CHECK (
  EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = food_orders.store_id AND s.ativo = true)
  AND COALESCE(total, 0) >= 0
  AND COALESCE(subtotal, 0) >= 0
  AND status = 'novo'
);

DROP POLICY IF EXISTS "food_items public insert" ON public.food_order_items;
CREATE POLICY "food_items public insert" ON public.food_order_items FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.food_orders o
    JOIN public.food_stores s ON s.id = o.store_id
    WHERE o.id = food_order_items.order_id AND s.ativo = true
  )
);

DROP POLICY IF EXISTS "Anyone can create access requests" ON public.access_requests;
CREATE POLICY "Anyone can create access requests" ON public.access_requests FOR INSERT TO anon, authenticated
WITH CHECK (status = 'pendente' AND aprovado_por IS NULL);
