CREATE POLICY "Company members can view their installment files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'installment-files'
  AND CASE
    WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN public.is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    ELSE false
  END
);