-- Create storage bucket for DP documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('dp-documents', 'dp-documents', true)
ON CONFLICT (id) DO NOTHING;

-- Create policy to allow authenticated users to upload files
CREATE POLICY "Authenticated users can upload DP documents"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'dp-documents');

-- Create policy to allow authenticated users to view files
CREATE POLICY "Authenticated users can view DP documents"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'dp-documents');

-- Create policy to allow authenticated users to update files
CREATE POLICY "Authenticated users can update DP documents"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'dp-documents');

-- Create policy to allow authenticated users to delete files
CREATE POLICY "Authenticated users can delete DP documents"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'dp-documents');