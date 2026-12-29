-- Acesso à lista de colaboradores (RH) para usuários do cliente.
-- Reexecuta a correção que não chegou ao banco (20270117000000_rh_employee_access_fix.sql)
-- porque o Supabase estava desconectado. Idempotente: pode rodar quantas vezes for preciso.
--
-- Regra: enxerga a lista de colaboradores quem é membro ativo da empresa com
--   • papel de cliente com acesso a RH (cliente_admin, cliente_rh, cliente_gestor, cliente_financeiro), ou
--   • função rh / financeiro, ou
--   • algum módulo de RH liberado em modulos_cliente.
-- As policies já existentes (admins, DP, responsáveis, usuários internos) continuam valendo.

DROP POLICY IF EXISTS employees_cliente_module_view ON public.employees;
CREATE POLICY employees_cliente_module_view
  ON public.employees
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.company_id = employees.company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'ativo'
        AND (
          cm.role_cliente IN ('cliente_admin', 'cliente_rh', 'cliente_gestor', 'cliente_financeiro')
          OR cm.funcao IN ('rh', 'financeiro')
          OR COALESCE(cm.modulos_cliente, ARRAY[]::text[]) && ARRAY[
            'rh', 'rh_lista', 'rh_dashboard', 'rh_salarios', 'rh_folha_recibos',
            'rh_metas', 'rh_adiantamentos', 'rh_contratos', 'rh_rescisao', 'funcionarios'
          ]::text[]
        )
    )
  );

-- Escrita (criar/editar/excluir colaborador) para quem tem papel de RH/admin do cliente
-- ou o módulo de lista de funcionários com permissão de escrita.
DROP POLICY IF EXISTS employees_cliente_module_write ON public.employees;
CREATE POLICY employees_cliente_module_write
  ON public.employees
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.company_id = employees.company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'ativo'
        AND (
          cm.role_cliente IN ('cliente_admin', 'cliente_rh')
          OR COALESCE(cm.modulos_escrita, ARRAY[]::text[]) && ARRAY['rh_lista', 'funcionarios']::text[]
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.company_members cm
      WHERE cm.company_id = employees.company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'ativo'
        AND (
          cm.role_cliente IN ('cliente_admin', 'cliente_rh')
          OR COALESCE(cm.modulos_escrita, ARRAY[]::text[]) && ARRAY['rh_lista', 'funcionarios']::text[]
        )
    )
  );
