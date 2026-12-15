-- Add policy to allow company financial responsibles to view pdv_customers
CREATE POLICY "Company financial responsibles can view pdv_customers" 
ON public.pdv_customers 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid() 
      AND cr.company_id = pdv_customers.company_id
      AND cr.departamento = 'financeiro'
  )
);

-- Ensure company_responsibles is viewable by the user themselves if needed, 
-- but the RLS for SELECT on company_responsibles usually needs to be checked.
-- Currently, internal users can view it. If an external user is assigned as responsible, 
-- they might need access. 

-- Let's also check if external users who are responsibles can view their own responsibility records
CREATE POLICY "Users can view their own responsibility records"
ON public.company_responsibles
FOR SELECT
USING (user_id = auth.uid());
