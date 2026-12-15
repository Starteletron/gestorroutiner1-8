-- Companies table
CREATE TABLE public.companies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cnpj TEXT NOT NULL UNIQUE,
  razao_social TEXT NOT NULL,
  nome_fantasia TEXT,
  endereco_rua TEXT,
  endereco_numero TEXT,
  endereco_complemento TEXT,
  endereco_bairro TEXT,
  endereco_cidade TEXT,
  endereco_uf TEXT,
  endereco_cep TEXT,
  regime_tributario TEXT,
  cnaes TEXT,
  telefone TEXT,
  email TEXT,
  certificado_digital_vencimento DATE,
  google_drive_link TEXT,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo')),
  configuracoes JSONB DEFAULT '{"financeiro_habilitado": true, "dp_habilitado": true, "pdv_habilitado": false, "lancamentos_manuais": true, "feedback_habilitado": true}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- Create policies for companies
CREATE POLICY "Admins can do everything on companies"
ON public.companies
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view companies"
ON public.companies
FOR SELECT
USING (is_internal_user(auth.uid()));

-- Company Documents table
CREATE TABLE public.company_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT,
  arquivo_url TEXT,
  link_externo TEXT,
  validade DATE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_documents ENABLE ROW LEVEL SECURITY;

-- Policies for company_documents
CREATE POLICY "Admins can do everything on company_documents"
ON public.company_documents
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_documents"
ON public.company_documents
FOR SELECT
USING (is_internal_user(auth.uid()));

-- Company Members (Sócios/Acessos) table
CREATE TABLE public.company_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  telefone TEXT,
  cpf TEXT,
  funcao TEXT DEFAULT 'socio',
  role_cliente TEXT DEFAULT 'cliente_admin' CHECK (role_cliente IN ('cliente_admin', 'cliente_gestor', 'cliente_rh', 'cliente_financeiro', 'cliente_readonly')),
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('ativo', 'inativo', 'pendente')),
  invite_token TEXT,
  invite_sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

-- Policies for company_members
CREATE POLICY "Admins can do everything on company_members"
ON public.company_members
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_members"
ON public.company_members
FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Members can view their own company members"
ON public.company_members
FOR SELECT
USING (user_id = auth.uid());

-- Create triggers for updated_at
CREATE TRIGGER update_companies_updated_at
BEFORE UPDATE ON public.companies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_documents_updated_at
BEFORE UPDATE ON public.company_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_members_updated_at
BEFORE UPDATE ON public.company_members
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add company_id to profiles for external users
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;