CREATE POLICY "Internal users can upload app downloads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'app-downloads' AND public.is_internal_user());

CREATE POLICY "Internal users can update app downloads"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'app-downloads' AND public.is_internal_user());