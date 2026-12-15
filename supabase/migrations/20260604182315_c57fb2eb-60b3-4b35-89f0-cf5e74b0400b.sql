
DROP POLICY IF EXISTS "Authenticated users can read company documents" ON storage.objects;

DROP POLICY IF EXISTS "Users can view attachments from their company" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own attachments" ON storage.objects;

CREATE POLICY "Chat attachments - company members can view"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND (
    is_internal_user(auth.uid())
    OR is_admin(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  )
);

CREATE POLICY "Chat attachments - company members can upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'chat-attachments'
  AND (
    is_internal_user(auth.uid())
    OR is_admin(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  )
);
