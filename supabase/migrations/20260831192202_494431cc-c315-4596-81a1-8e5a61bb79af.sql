CREATE POLICY "Public can read app downloads"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'app-downloads');