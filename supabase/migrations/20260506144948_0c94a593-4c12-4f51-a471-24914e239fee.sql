-- Drop existing policies that might be causing conflicts or restrictive access
DROP POLICY IF EXISTS "Users can view customers of their company" ON public.pdv_customers;
DROP POLICY IF EXISTS "Company members with client module can view pdv_customers" ON public.pdv_customers;
DROP POLICY IF EXISTS "Company financial responsibles can view pdv_customers" ON public.pdv_customers;

-- Create a more comprehensive view policy
CREATE POLICY "View customers access policy"
ON public.pdv_customers
FOR SELECT
USING (
  -- 1. Internal users and Admins
  is_internal_user(auth.uid()) OR is_admin(auth.uid()) OR
  
  -- 2. Members of the company with the module enabled or general access
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
    AND cm.company_id = pdv_customers.company_id
    AND cm.status = 'ativo'
    AND (
      -- Has general clients access
      cm.modulos_cliente @> ARRAY['clientes'::text] 
      OR cm.modulos_cliente @> ARRAY['pdv_clientes'::text]
      -- Or is a manager/admin within the client scope
      OR cm.role_cliente IN ('cliente_admin', 'cliente_gerente')
    )
  ) OR
  
  -- 3. Financial responsibles for the company
  EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid()
    AND cr.company_id = pdv_customers.company_id
    AND cr.departamento = 'financeiro'
  )
);
