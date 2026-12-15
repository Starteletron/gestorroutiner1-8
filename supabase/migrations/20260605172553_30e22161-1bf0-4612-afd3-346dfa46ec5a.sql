
-- Avatars: drop overly broad policies, keep owner-scoped ones
DROP POLICY IF EXISTS "Users can delete avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can update avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload avatars" ON storage.objects;
-- Keep "Anyone can view avatars" since avatars are public images;
-- drop the duplicate SELECT policy for hygiene
DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;

-- Damage photos: restrict DELETE to internal staff/admins only.
-- The bucket path does not contain company_id, so we cannot ownership-check by path.
DROP POLICY IF EXISTS "Authenticated users can delete damage photos" ON storage.objects;
CREATE POLICY "Internal staff can delete damage photos"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'damage-photos'
  AND (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
);

-- Order receipts: remove anon access, restrict INSERT/SELECT to authenticated
-- members of the company whose id is the first folder of the object path.
DROP POLICY IF EXISTS "Anyone can upload order receipts" ON storage.objects;
DROP POLICY IF EXISTS "Read order receipts via signed URLs" ON storage.objects;

CREATE POLICY "Company members can upload order receipts"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'order-receipts'
  AND auth.uid() IS NOT NULL
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(
      ((storage.foldername(name))[1])::uuid,
      auth.uid()
    )
  )
);

CREATE POLICY "Company members can read order receipts"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'order-receipts'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(
      ((storage.foldername(name))[1])::uuid,
      auth.uid()
    )
  )
);
