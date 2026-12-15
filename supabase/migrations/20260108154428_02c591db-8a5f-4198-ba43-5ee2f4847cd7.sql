-- Adicionar coluna de departamento ao profile (usuário pertence a um departamento)
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS departamento public.department_type;

-- Criar tabela de responsáveis por empresa (cada empresa pode ter um responsável por departamento)
CREATE TABLE public.company_responsibles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  departamento public.department_type NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_backup BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, departamento, user_id)
);

-- Enable RLS
ALTER TABLE public.company_responsibles ENABLE ROW LEVEL SECURITY;

-- Policies for company_responsibles
CREATE POLICY "Admins can manage company_responsibles" 
ON public.company_responsibles 
FOR ALL 
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_responsibles" 
ON public.company_responsibles 
FOR SELECT 
USING (public.is_internal_user(auth.uid()));

-- Função para verificar se usuário é responsável pela empresa
CREATE OR REPLACE FUNCTION public.is_responsible_for_company(
  _user_id UUID, 
  _company_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.company_responsibles
    WHERE user_id = _user_id 
      AND company_id = _company_id
  )
$$;

-- Função para buscar empresas que o usuário é responsável
CREATE OR REPLACE FUNCTION public.get_user_companies(_user_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT company_id 
  FROM public.company_responsibles
  WHERE user_id = _user_id
$$;

-- Trigger para updated_at
CREATE TRIGGER update_company_responsibles_updated_at
BEFORE UPDATE ON public.company_responsibles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Atualizar policy de companies para colaboradores verem apenas as suas
CREATE POLICY "Internal users can view assigned companies" 
ON public.companies 
FOR SELECT 
USING (
  public.is_admin(auth.uid()) OR
  (public.is_internal_user(auth.uid()) AND id IN (SELECT public.get_user_companies(auth.uid())))
);

-- Atualizar policy de competence_tasks para colaboradores verem tarefas das suas empresas
CREATE POLICY "Internal users can view assigned tasks" 
ON public.competence_tasks 
FOR SELECT 
USING (
  public.is_admin(auth.uid()) OR
  (public.is_internal_user(auth.uid()) AND company_id IN (SELECT public.get_user_companies(auth.uid())))
);

-- Criar índices para performance
CREATE INDEX IF NOT EXISTS idx_company_responsibles_company_id ON public.company_responsibles(company_id);
CREATE INDEX IF NOT EXISTS idx_company_responsibles_user_id ON public.company_responsibles(user_id);
CREATE INDEX IF NOT EXISTS idx_company_responsibles_departamento ON public.company_responsibles(departamento);
CREATE INDEX IF NOT EXISTS idx_profiles_departamento ON public.profiles(departamento);