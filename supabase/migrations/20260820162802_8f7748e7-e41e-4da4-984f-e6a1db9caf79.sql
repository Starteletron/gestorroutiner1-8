CREATE POLICY "Clients can view competences of accessible companies"
ON public.competences FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));