
CREATE TABLE public.bling_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL UNIQUE,
  client_id TEXT,
  client_secret TEXT,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT false,
  last_test_at TIMESTAMPTZ,
  last_test_status TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.bling_integrations ENABLE ROW LEVEL SECURITY;

-- Internal users (admin/responsible) can manage integrations
CREATE POLICY "Internal users can manage bling integrations"
ON public.bling_integrations
FOR ALL
TO authenticated
USING (
  public.is_internal_user(auth.uid())
  AND public.can_access_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_internal_user(auth.uid())
  AND public.can_access_company(auth.uid(), company_id)
);

-- Client admins can manage their company's integration
CREATE POLICY "Client admins can manage bling integrations"
ON public.bling_integrations
FOR ALL
TO authenticated
USING (
  public.is_client_admin_of_company(auth.uid(), company_id)
)
WITH CHECK (
  public.is_client_admin_of_company(auth.uid(), company_id)
);
