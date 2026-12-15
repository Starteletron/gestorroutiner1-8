-- Allow external users (clients) to view their own company via profile.company_id
CREATE POLICY "External users can view own company via profile"
ON public.companies
FOR SELECT
USING (
  id IN (
    SELECT company_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND company_id IS NOT NULL
  )
);

-- Allow external users (clients) to view companies via company_members
CREATE POLICY "External users can view own company via membership"
ON public.companies
FOR SELECT
USING (
  id IN (
    SELECT company_id 
    FROM public.company_members 
    WHERE user_id = auth.uid() AND status = 'ativo'
  )
);