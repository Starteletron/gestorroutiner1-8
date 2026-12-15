-- Allow authenticated users to upload to company-documents bucket
CREATE POLICY "Authenticated users can upload company documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'company-documents');

-- Allow authenticated users to read from company-documents bucket
CREATE POLICY "Authenticated users can read company documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'company-documents');

-- Make bucket public for reading (so getPublicUrl works)
UPDATE storage.buckets SET public = true WHERE id = 'company-documents';
