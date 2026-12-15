
-- ============================================
-- FIX 1: Instagram tokens exposed publicly
-- ============================================

-- Create a safe public view that excludes Instagram credentials
CREATE OR REPLACE VIEW public.company_store_config_public
WITH (security_invoker=on) AS
SELECT 
  id,
  company_id,
  ativo,
  created_at,
  updated_at
  -- Note: excludes instagram_access_token and instagram_user_id
FROM public.company_store_config;

-- Drop existing permissive SELECT policies on company_store_config
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN 
    SELECT policyname FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'company_store_config' AND cmd = 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.company_store_config', pol.policyname);
  END LOOP;
END $$;

-- Only company members/admins can read the full row (with tokens)
CREATE POLICY "Company members can view full store config"
ON public.company_store_config
FOR SELECT
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

-- ============================================
-- FIX 2: company-documents bucket over-broad SELECT
-- ============================================

-- Drop any overly broad SELECT policies on the company-documents bucket
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN 
    SELECT policyname FROM pg_policies 
    WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd = 'SELECT'
      AND (
        policyname ILIKE '%company-documents%authenticated%'
        OR policyname ILIKE '%company documents authenticated%'
        OR policyname ILIKE '%authenticated can view company documents%'
        OR policyname ILIKE '%authenticated users can view company-documents%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- Ensure scoped policy exists: only members of the owning company can read
DROP POLICY IF EXISTS "Company members can view their company documents" ON storage.objects;

CREATE POLICY "Company members can view their company documents"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'company-documents'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND public.is_member_of_company_or_parent(
        auth.uid(),
        ((storage.foldername(name))[1])::uuid
      )
    )
  )
);
