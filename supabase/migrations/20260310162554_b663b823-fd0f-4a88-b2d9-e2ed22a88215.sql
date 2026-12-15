
-- Create bucket for order payment receipts
INSERT INTO storage.buckets (id, name, public) VALUES ('order-receipts', 'order-receipts', true)
ON CONFLICT (id) DO NOTHING;

-- Allow anyone to upload to order-receipts (store customers are not auth users)
CREATE POLICY "Anyone can upload order receipts"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'order-receipts');

-- Allow public read access
CREATE POLICY "Public read order receipts"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'order-receipts');
