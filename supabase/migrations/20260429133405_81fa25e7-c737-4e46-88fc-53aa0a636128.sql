CREATE POLICY "Users can update members of their own company" 
ON public.company_members 
FOR UPDATE 
USING (
  company_id IN (
    SELECT m.company_id 
    FROM public.company_members m 
    WHERE m.user_id = auth.uid() 
    AND m.status = 'ativo'
  )
);