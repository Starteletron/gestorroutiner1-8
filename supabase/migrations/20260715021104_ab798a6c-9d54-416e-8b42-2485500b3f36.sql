ALTER TABLE public.company_members DROP CONSTRAINT IF EXISTS company_members_role_cliente_check;
ALTER TABLE public.company_members ADD CONSTRAINT company_members_role_cliente_check
  CHECK (role_cliente IS NULL OR role_cliente = ANY (ARRAY[
    'cliente_admin','cliente_gestor','cliente_rh','cliente_financeiro',
    'cliente_readonly','cliente_colaborador','cliente_pdv'
  ]));