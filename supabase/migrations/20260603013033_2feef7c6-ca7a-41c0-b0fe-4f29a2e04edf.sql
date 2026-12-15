
DROP POLICY IF EXISTS "DP internal users can upload documents" ON storage.objects;
DROP POLICY IF EXISTS "DP internal users can update documents" ON storage.objects;
DROP POLICY IF EXISTS "DP internal users can delete documents" ON storage.objects;

CREATE POLICY "DP internal users can upload documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
);

CREATE POLICY "DP internal users can update documents"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
)
WITH CHECK (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
);

CREATE POLICY "DP internal users can delete documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'dp-documents'
  AND (
    is_admin(auth.uid())
    OR (is_internal_user(auth.uid()) AND user_has_department(auth.uid(), 'dp'::department_type))
  )
);
