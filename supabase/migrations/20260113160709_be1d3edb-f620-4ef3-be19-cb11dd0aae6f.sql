-- Fix dp-documents storage bucket security
-- 1. Change bucket to private
UPDATE storage.buckets 
SET public = false 
WHERE id = 'dp-documents';

-- 2. Drop existing overly permissive policies
DROP POLICY IF EXISTS "Authenticated users can upload DP documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view DP documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update DP documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete DP documents" ON storage.objects;

-- 3. Create new restrictive policies for dp-documents bucket

-- Only internal DP department users can upload documents
CREATE POLICY "DP internal users can upload documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
);

-- Internal DP users can view all documents, OR users who are members of the company in the file path
CREATE POLICY "DP users and company members can view documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'dp-documents' AND (
    -- Internal DP users can see all
    (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'))
    OR
    -- Internal admins can see all
    public.is_admin(auth.uid())
    OR
    -- Company members can view their company's documents (path starts with company_id)
    EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
        AND cm.status = 'ativo'
        AND storage.objects.name LIKE cm.company_id::text || '/%'
    )
  )
);

-- Only internal DP users can update documents
CREATE POLICY "DP internal users can update documents"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
)
WITH CHECK (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
);

-- Only internal DP users can delete documents
CREATE POLICY "DP internal users can delete documents"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'dp-documents' AND 
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'dp')
);