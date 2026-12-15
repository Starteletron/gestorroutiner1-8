-- Create storage bucket for company documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-documents', 'company-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Create RLS policies for the bucket
CREATE POLICY "Internal users can upload company documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'company-documents' 
  AND public.is_internal_user(auth.uid())
);

CREATE POLICY "Internal users can view company documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-documents' 
  AND public.is_internal_user(auth.uid())
);

CREATE POLICY "Internal users can delete company documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'company-documents' 
  AND public.is_internal_user(auth.uid())
);

CREATE POLICY "Client users can view their company documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-documents' 
  AND (
    -- Extract company_id from path (format: company_id/filename)
    public.is_company_member(auth.uid(), (storage.foldername(name))[1]::uuid)
  )
);

-- Add column for storing uploaded file path
ALTER TABLE company_documents 
ADD COLUMN IF NOT EXISTS arquivo_path TEXT,
ADD COLUMN IF NOT EXISTS tipo_anexo TEXT DEFAULT 'link' CHECK (tipo_anexo IN ('link', 'upload'));