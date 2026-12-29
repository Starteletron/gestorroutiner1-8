-- Corrige o acesso à lista de colaboradores (RH / Lista de Funcionários).
-- Antes, can_access_employee_pii só reconhecia role_cliente = cliente_admin/cliente_rh
-- ou funcao = financeiro. Usuários com permissão de RH concedida pelos módulos
-- (rh, rh_lista, funcionarios, rh_salarios...) ou com funcao = 'rh' ficavam sem acesso
-- e a tela exibia "Você não possui permissão para visualizar os dados de RH".

CREATE OR REPLACE FUNCTION public.can_access_employee_pii(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    public.is_admin(_user_id)
    OR (public.is_internal_user(_user_id) AND public.user_has_department(_user_id, 'dp'::department_type))
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = _company_id
        AND cm.user_id = _user_id
        AND cm.status = 'ativo'
        AND (
          cm.role_cliente IN ('cliente_admin', 'cliente_rh')
          OR cm.funcao IN ('rh', 'financeiro')
          OR COALESCE(cm.modulos_cliente, ARRAY[]::text[]) && ARRAY[
            'rh', 'rh_lista', 'rh_dashboard', 'rh_salarios', 'rh_folha_recibos',
            'rh_metas', 'rh_adiantamentos', 'rh_contratos', 'rh_rescisao', 'funcionarios'
          ]::text[]
          OR COALESCE(cm.modulos_escrita, ARRAY[]::text[]) && ARRAY[
            'rh', 'rh_lista', 'rh_dashboard', 'rh_salarios', 'rh_folha_recibos',
            'rh_metas', 'rh_adiantamentos', 'rh_contratos', 'rh_rescisao', 'funcionarios'
          ]::text[]
        )
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = _user_id
          AND ur.role::text IN ('cliente_rh', 'cliente_admin')
      )
      AND (
        EXISTS (
          SELECT 1 FROM public.company_members cm2
          WHERE cm2.company_id = _company_id
            AND cm2.user_id = _user_id
            AND cm2.status = 'ativo'
        )
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = _user_id AND p.company_id = _company_id
        )
      )
    )
$function$;

-- Reconhece também funcao = 'rh' e permissões concedidas por módulos de RH.
CREATE OR REPLACE FUNCTION public.is_company_rh(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND status = 'ativo'
      AND (
        funcao IN ('rh', 'financeiro')
        OR role_cliente IN ('cliente_admin', 'cliente_rh')
        OR COALESCE(modulos_cliente, ARRAY[]::text[]) && ARRAY[
          'rh', 'rh_lista', 'rh_dashboard', 'rh_salarios', 'rh_folha_recibos',
          'rh_metas', 'rh_adiantamentos', 'rh_contratos', 'rh_rescisao', 'funcionarios'
        ]::text[]
      )
  )
$function$;

-- Permissão de escrita (criar/editar/excluir) para o RH da empresa.
CREATE OR REPLACE FUNCTION public.can_manage_company_employees(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    public.is_admin(_user_id)
    OR (public.is_internal_user(_user_id) AND public.user_has_department(_user_id, 'dp'::department_type))
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = _company_id
        AND cm.user_id = _user_id
        AND cm.status = 'ativo'
        AND (
          cm.role_cliente IN ('cliente_admin', 'cliente_rh')
          OR cm.funcao = 'rh'
          OR COALESCE(cm.modulos_escrita, ARRAY[]::text[]) && ARRAY['rh', 'rh_lista', 'funcionarios']::text[]
        )
    )
$function$;

-- Leitura: qualquer usuário reconhecido por can_access_employee_pii vê os colaboradores da empresa.
DROP POLICY IF EXISTS "employees_cliente_hr_access" ON public.employees;
CREATE POLICY "employees_cliente_hr_access"
ON public.employees
FOR SELECT
USING (public.can_access_employee_pii(auth.uid(), company_id));

-- Escrita: RH da empresa pode cadastrar, editar e excluir colaboradores.
DROP POLICY IF EXISTS "employees_rh_manage" ON public.employees;
CREATE POLICY "employees_rh_manage"
ON public.employees
FOR ALL
USING (public.can_manage_company_employees(auth.uid(), company_id))
WITH CHECK (public.can_manage_company_employees(auth.uid(), company_id));
