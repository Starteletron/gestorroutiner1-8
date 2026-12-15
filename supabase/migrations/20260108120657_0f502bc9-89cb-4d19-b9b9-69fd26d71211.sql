-- Allow external users to view documents for their own company
CREATE POLICY "External users can view own company documents"
ON public.company_documents
FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles 
    WHERE id = auth.uid() AND company_id IS NOT NULL
  )
);

-- Also add policy for company_members to view their company's documents
CREATE POLICY "Company members can view own company documents"
ON public.company_documents
FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.company_members 
    WHERE user_id = auth.uid()
  )
);