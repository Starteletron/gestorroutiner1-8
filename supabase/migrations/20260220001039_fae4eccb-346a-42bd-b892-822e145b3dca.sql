-- Allow cliente_admin users to view all members of their company
CREATE POLICY "Client admins can view all company members"
ON public.company_members
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.company_id = company_members.company_id
      AND cm.status = 'ativo'
      AND cm.role_cliente = 'cliente_admin'
  )
);