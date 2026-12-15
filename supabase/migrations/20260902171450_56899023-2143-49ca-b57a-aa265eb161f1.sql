DROP POLICY IF EXISTS "Client members can view competence_tasks" ON public.competence_tasks;
CREATE POLICY "Clients can view accessible company DP tasks"
ON public.competence_tasks
FOR SELECT
TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "DP users and company members can view documents" ON storage.objects;
CREATE POLICY "DP users and accessible company clients can view documents"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'dp-documents'
  AND (
    public.is_admin(auth.uid())
    OR (public.is_internal_user(auth.uid()) AND public.user_has_department(auth.uid(), 'dp'::public.department_type))
    OR EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE objects.name LIKE c.id::text || '/%'
        AND public.can_access_company(auth.uid(), c.id)
    )
  )
);