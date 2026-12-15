-- Permitir company_id nulo para processos de abertura
ALTER TABLE public.company_processes ALTER COLUMN company_id DROP NOT NULL;

-- Adicionar campos para dados da nova empresa (abertura)
ALTER TABLE public.company_processes 
ADD COLUMN IF NOT EXISTS nova_razao_social TEXT,
ADD COLUMN IF NOT EXISTS nova_cnpj TEXT,
ADD COLUMN IF NOT EXISTS nova_nome_fantasia TEXT,
ADD COLUMN IF NOT EXISTS nova_email TEXT,
ADD COLUMN IF NOT EXISTS nova_telefone TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_cep TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_rua TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_numero TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_bairro TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_cidade TEXT,
ADD COLUMN IF NOT EXISTS nova_endereco_uf TEXT,
ADD COLUMN IF NOT EXISTS convertido_cliente BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS empresa_criada_id UUID REFERENCES public.companies(id);

-- Atualizar RLS para permitir processos sem company_id
DROP POLICY IF EXISTS "Admins e internos podem ver todos os processos" ON public.company_processes;
CREATE POLICY "Admins e internos podem ver todos os processos" 
ON public.company_processes 
FOR SELECT 
USING (
  public.is_admin(auth.uid()) OR 
  public.is_internal_user(auth.uid())
);

DROP POLICY IF EXISTS "Admins e internos podem criar processos" ON public.company_processes;
CREATE POLICY "Admins e internos podem criar processos" 
ON public.company_processes 
FOR INSERT 
WITH CHECK (
  public.is_admin(auth.uid()) OR 
  public.is_internal_user(auth.uid())
);

DROP POLICY IF EXISTS "Admins e internos podem atualizar processos" ON public.company_processes;
CREATE POLICY "Admins e internos podem atualizar processos" 
ON public.company_processes 
FOR UPDATE 
USING (
  public.is_admin(auth.uid()) OR 
  public.is_internal_user(auth.uid())
);

DROP POLICY IF EXISTS "Admins podem deletar processos" ON public.company_processes;
CREATE POLICY "Admins podem deletar processos" 
ON public.company_processes 
FOR DELETE 
USING (public.is_admin(auth.uid()));