-- Drop if exists to avoid errors and recreate
DROP POLICY IF EXISTS "Company members with client module can view pdv_customers" ON public.pdv_customers;

CREATE POLICY "Company members with client module can view pdv_customers" 
ON public.pdv_customers 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid() 
      AND cm.company_id = pdv_customers.company_id
      AND cm.status = 'ativo'
      AND (
        cm.modulos_cliente @> ARRAY['clientes']::text[] 
        OR cm.modulos_cliente @> ARRAY['pdv_clientes']::text[]
      )
  )
);
