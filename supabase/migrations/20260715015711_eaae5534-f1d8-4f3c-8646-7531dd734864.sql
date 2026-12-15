GRANT SELECT ON public.company_responsibles TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT SELECT ON public.tenants TO authenticated;
GRANT SELECT ON public.companies TO authenticated;
GRANT SELECT ON public.user_departments TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;

GRANT INSERT, UPDATE, DELETE ON public.company_responsibles TO authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.user_departments TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;

GRANT ALL ON public.company_responsibles TO service_role;
GRANT ALL ON public.profiles TO service_role;
GRANT ALL ON public.tenants TO service_role;
GRANT ALL ON public.companies TO service_role;
GRANT ALL ON public.user_departments TO service_role;
GRANT ALL ON public.user_roles TO service_role;