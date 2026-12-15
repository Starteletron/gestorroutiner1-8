CREATE POLICY "Client members can view competence_tasks"
ON public.competence_tasks
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = competence_tasks.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);