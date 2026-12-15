DROP POLICY IF EXISTS "Users can manage customers of their company" ON public.pdv_customers;

CREATE POLICY "Authorized members can manage company customers"
ON public.pdv_customers
FOR ALL
TO authenticated
USING (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.company_id = pdv_customers.company_id
      AND cm.status = 'ativo'
      AND (
        cm.modulos_cliente @> ARRAY['clientes'::text]
        OR cm.modulos_cliente @> ARRAY['pdv_clientes'::text]
        OR cm.role_cliente = ANY (ARRAY['cliente_admin'::text, 'cliente_gerente'::text])
      )
  )
  OR EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid()
      AND cr.company_id = pdv_customers.company_id
      AND cr.departamento = 'financeiro'::department_type
  )
)
WITH CHECK (
  is_internal_user(auth.uid())
  OR is_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.company_id = pdv_customers.company_id
      AND cm.status = 'ativo'
      AND (
        cm.modulos_cliente @> ARRAY['clientes'::text]
        OR cm.modulos_cliente @> ARRAY['pdv_clientes'::text]
        OR cm.role_cliente = ANY (ARRAY['cliente_admin'::text, 'cliente_gerente'::text])
      )
  )
  OR EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    WHERE cr.user_id = auth.uid()
      AND cr.company_id = pdv_customers.company_id
      AND cr.departamento = 'financeiro'::department_type
  )
);