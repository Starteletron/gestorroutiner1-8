CREATE POLICY "Internal users can insert competence_tasks"
ON public.competence_tasks
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

DROP POLICY IF EXISTS "Internal users can update competence_tasks" ON public.competence_tasks;
CREATE POLICY "Internal users can update competence_tasks"
ON public.competence_tasks
FOR UPDATE
TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete competence_tasks"
ON public.competence_tasks
FOR DELETE
TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.competence_tasks TO authenticated;