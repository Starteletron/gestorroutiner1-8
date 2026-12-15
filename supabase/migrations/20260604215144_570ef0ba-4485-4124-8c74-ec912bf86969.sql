
-- Fix company-documents storage INSERT policy to verify company ownership
DROP POLICY IF EXISTS "Authenticated users can upload company documents" ON storage.objects;

CREATE POLICY "Company members can upload company documents"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'company-documents'
  AND (
    is_admin(auth.uid())
    OR is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  )
);
