DROP POLICY IF EXISTS "Clients can view competences of accessible companies" ON public.competences;
CREATE POLICY "Clients can view competences of accessible companies"
ON public.competences
FOR SELECT
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR EXISTS (
    SELECT 1
    FROM public.competence_tasks ct
    WHERE ct.competence_id = competences.id
      AND public.can_access_company(auth.uid(), ct.company_id)
  )
);