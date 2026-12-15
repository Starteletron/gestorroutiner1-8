-- 1. competences: remove blanket authenticated read
DROP POLICY IF EXISTS "Authenticated users can view competences" ON public.competences;

-- 2. office_settings: restrict reads to internal users / admins of the same tenant
DROP POLICY IF EXISTS "Tenant users can view office settings" ON public.office_settings;
CREATE POLICY "Internal tenant users can view office settings"
ON public.office_settings
FOR SELECT
TO authenticated
USING (
  is_super_admin(auth.uid())
  OR (
    (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- 3. order-receipts storage policies: fix reversed function arguments
DROP POLICY IF EXISTS "Company members can read order receipts" ON storage.objects;
CREATE POLICY "Company members can read order receipts"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'order-receipts'
  AND (
    is_admin(auth.uid())
    OR is_internal_user(auth.uid())
    OR is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
  )
);

DROP POLICY IF EXISTS "Company members can upload order receipts" ON storage.objects;
CREATE POLICY "Company members can upload order receipts"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'order-receipts'
  AND auth.uid() IS NOT NULL
  AND (
    is_admin(auth.uid())
    OR is_internal_user(auth.uid())
    OR is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
  )
);

-- 4. SECURITY DEFINER functions that must not be callable anonymously
REVOKE ALL ON FUNCTION public.expire_quotes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_quotes() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.next_quote_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_quote_number(uuid) TO authenticated, service_role;