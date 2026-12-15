
-- 1) Fix privilege escalation on company_members
DROP POLICY IF EXISTS "Users can update members of their own company" ON public.company_members;

CREATE POLICY "Client admins and RH can update company members"
ON public.company_members
FOR UPDATE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_client_admin_of_company(auth.uid(), company_id)
  OR public.is_company_rh(auth.uid(), company_id)
)
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_client_admin_of_company(auth.uid(), company_id)
  OR public.is_company_rh(auth.uid(), company_id)
);

-- 2) Move Instagram OAuth credentials out of anon-readable table
CREATE TABLE IF NOT EXISTS public.company_store_instagram_credentials (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  instagram_access_token text,
  instagram_user_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_store_instagram_credentials TO authenticated;
GRANT ALL ON public.company_store_instagram_credentials TO service_role;

ALTER TABLE public.company_store_instagram_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins/internal/company members can view IG credentials"
ON public.company_store_instagram_credentials
FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Company members can insert IG credentials"
ON public.company_store_instagram_credentials
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.can_access_company(auth.uid(), company_id)
);

CREATE POLICY "Company members can update IG credentials"
ON public.company_store_instagram_credentials
FOR UPDATE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.can_access_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.can_access_company(auth.uid(), company_id)
);

CREATE POLICY "Admins can delete IG credentials"
ON public.company_store_instagram_credentials
FOR DELETE
TO authenticated
USING (public.is_admin(auth.uid()));

-- Migrate existing data
INSERT INTO public.company_store_instagram_credentials (company_id, instagram_access_token, instagram_user_id)
SELECT company_id, instagram_access_token, instagram_user_id
FROM public.company_store_config
WHERE instagram_access_token IS NOT NULL OR instagram_user_id IS NOT NULL
ON CONFLICT (company_id) DO NOTHING;

-- Drop sensitive columns from anon-readable table
ALTER TABLE public.company_store_config DROP COLUMN IF EXISTS instagram_access_token;
ALTER TABLE public.company_store_config DROP COLUMN IF EXISTS instagram_user_id;

-- updated_at trigger
CREATE TRIGGER trg_company_store_instagram_credentials_updated_at
BEFORE UPDATE ON public.company_store_instagram_credentials
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
