CREATE POLICY "profiles_company_coworkers"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm1
    JOIN public.company_members cm2 ON cm1.company_id = cm2.company_id
    WHERE cm1.user_id = auth.uid()
      AND cm2.user_id = profiles.id
      AND cm1.status = 'ativo'
      AND cm2.status = 'ativo'
  )
);