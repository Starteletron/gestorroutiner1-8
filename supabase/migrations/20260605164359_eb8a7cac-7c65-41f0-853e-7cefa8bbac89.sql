-- Allow store customers (anon) and authenticated users to upload receipts; reads only via signed URLs (RLS allows SELECT so signing works)
DROP POLICY IF EXISTS "Anyone can upload order receipts" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload order receipts" ON storage.objects;
CREATE POLICY "Anyone can upload order receipts"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'order-receipts');

DROP POLICY IF EXISTS "Public read order receipts" ON storage.objects;
DROP POLICY IF EXISTS "Read order receipts via signed URLs" ON storage.objects;
CREATE POLICY "Read order receipts via signed URLs"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'order-receipts');