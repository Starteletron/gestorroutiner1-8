
DROP POLICY IF EXISTS "food_comprovantes public upload" ON storage.objects;
CREATE POLICY "food_comprovantes public upload"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'food-comprovantes');

DROP POLICY IF EXISTS "food_comprovantes public read" ON storage.objects;
CREATE POLICY "food_comprovantes public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'food-comprovantes');
