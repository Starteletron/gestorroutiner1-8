-- 1. Criar tabela user_departments (permite múltiplos departamentos por usuário)
CREATE TABLE public.user_departments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    departamento public.department_type NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    UNIQUE (user_id, departamento)
);

-- Enable RLS
ALTER TABLE public.user_departments ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage user_departments"
ON public.user_departments FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Users can view own departments"
ON public.user_departments FOR SELECT
USING (user_id = auth.uid());

-- 2. Criar tabela company_modules (plano por setor por empresa)
CREATE TABLE public.company_modules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    departamento public.department_type NOT NULL,
    status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo', 'suspenso')),
    data_inicio date DEFAULT now(),
    data_fim date,
    observacao text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    UNIQUE (company_id, departamento)
);

-- Enable RLS
ALTER TABLE public.company_modules ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage company_modules"
ON public.company_modules FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_modules"
ON public.company_modules FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Company members can view own company_modules"
ON public.company_modules FOR SELECT
USING (company_id IN (
    SELECT company_id FROM company_members WHERE user_id = auth.uid()
) OR company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
));

-- Trigger for updated_at
CREATE TRIGGER update_company_modules_updated_at
BEFORE UPDATE ON public.company_modules
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Adicionar coluna visibilidade na tabela company_documents
ALTER TABLE public.company_documents 
ADD COLUMN IF NOT EXISTS visibilidade text NOT NULL DEFAULT 'interno' 
CHECK (visibilidade IN ('interno', 'cliente', 'ambos'));

-- 4. Criar função para verificar se usuário tem departamento específico
CREATE OR REPLACE FUNCTION public.user_has_department(_user_id uuid, _departamento department_type)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_departments
    WHERE user_id = _user_id AND departamento = _departamento
  )
$$;

-- 5. Criar função para listar departamentos do usuário
CREATE OR REPLACE FUNCTION public.get_user_departments(_user_id uuid)
RETURNS SETOF department_type
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT departamento FROM public.user_departments
  WHERE user_id = _user_id
$$;

-- 6. Migrar dados existentes: criar user_departments a partir de profiles.departamento
INSERT INTO public.user_departments (user_id, departamento)
SELECT id, departamento
FROM public.profiles
WHERE departamento IS NOT NULL
  AND user_type = 'internal'
ON CONFLICT (user_id, departamento) DO NOTHING;