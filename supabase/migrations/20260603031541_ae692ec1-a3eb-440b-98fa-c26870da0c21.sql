DROP POLICY IF EXISTS "Anyone can upload order receipts" ON storage.objects;

CREATE POLICY "Authenticated users can upload order receipts"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'order-receipts');