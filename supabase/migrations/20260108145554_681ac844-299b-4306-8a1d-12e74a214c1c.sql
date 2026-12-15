-- Add plan and access limit fields to companies
ALTER TABLE public.companies
ADD COLUMN IF NOT EXISTS plano_nome TEXT DEFAULT 'essencial',
ADD COLUMN IF NOT EXISTS valor_plano DECIMAL(10,2),
ADD COLUMN IF NOT EXISTS socios_inclusos INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS funcionarios_contratados INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS limite_usuarios_cliente INTEGER DEFAULT 2;

-- Add cliente_pdv to the app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'cliente_pdv';

-- Create function to count active client users for a company
CREATE OR REPLACE FUNCTION public.count_active_client_users(p_company_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(COUNT(*)::INTEGER, 0)
  FROM public.company_members
  WHERE company_id = p_company_id
    AND status = 'ativo';
$$;

-- Create function to check if company can add more users
CREATE OR REPLACE FUNCTION public.can_add_client_user(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    public.count_active_client_users(p_company_id) < 
    COALESCE((SELECT limite_usuarios_cliente FROM public.companies WHERE id = p_company_id), 2);
$$;