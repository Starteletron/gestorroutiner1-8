-- Drop the old restrictive policy
DROP POLICY "Cliente admin can manage products" ON public.products;

-- Create a broader policy that covers company_members too
CREATE POLICY "Company members can manage products"
ON public.products
FOR ALL
USING (
  company_id IN (
    SELECT cm.company_id FROM public.company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
  OR
  company_id = (SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid())
)
WITH CHECK (
  company_id IN (
    SELECT cm.company_id FROM public.company_members cm
    WHERE cm.user_id = auth.uid() AND cm.status = 'ativo'
  )
  OR
  company_id = (SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid())
);