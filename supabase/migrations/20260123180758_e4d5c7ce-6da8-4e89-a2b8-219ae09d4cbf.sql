-- Add tenant_id column to profiles first
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS tenant_id UUID;

-- Create tenants table for accounting offices (escritórios)
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  cnpj TEXT,
  email TEXT,
  telefone TEXT,
  plano TEXT NOT NULL DEFAULT 'basico',
  valor_mensal NUMERIC NOT NULL DEFAULT 0,
  dia_vencimento INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'ativo',
  limite_empresas INTEGER NOT NULL DEFAULT 50,
  limite_usuarios INTEGER NOT NULL DEFAULT 10,
  modulos_habilitados TEXT[] DEFAULT ARRAY['fiscal', 'contabil', 'dp', 'processual', 'financeiro']::TEXT[],
  logo_url TEXT,
  whatsapp TEXT,
  instagram TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add foreign key constraint to profiles.tenant_id
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_tenant_id_fkey
FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);

-- Enable RLS
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

-- Policies: Only super_admin can manage tenants
CREATE POLICY "Super admins can view all tenants"
ON public.tenants
FOR SELECT
USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Super admins can create tenants"
ON public.tenants
FOR INSERT
WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Super admins can update tenants"
ON public.tenants
FOR UPDATE
USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Super admins can delete tenants"
ON public.tenants
FOR DELETE
USING (public.is_super_admin(auth.uid()));

-- Internal users can view their own tenant
CREATE POLICY "Internal users can view their tenant"
ON public.tenants
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.tenant_id = tenants.id
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_tenants_updated_at
BEFORE UPDATE ON public.tenants
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();