CREATE TABLE public.company_financial_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  include_app_expenses_in_transactions boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_financial_settings TO authenticated;
GRANT ALL ON public.company_financial_settings TO service_role;

ALTER TABLE public.company_financial_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver configuracoes financeiras da empresa"
ON public.company_financial_settings
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Gerenciar configuracoes financeiras da empresa"
ON public.company_financial_settings
FOR ALL
TO authenticated
USING (public.is_internal_user(auth.uid()) OR public.is_client_admin_of_company(auth.uid(), company_id))
WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_client_admin_of_company(auth.uid(), company_id));

CREATE TRIGGER update_company_financial_settings_updated_at
BEFORE UPDATE ON public.company_financial_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();