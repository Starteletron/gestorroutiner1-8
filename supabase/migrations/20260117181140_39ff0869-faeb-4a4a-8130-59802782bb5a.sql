-- Tabela para tokens de cadastro de funcionários
CREATE TABLE public.employee_registration_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  token VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Índice para busca rápida por token
CREATE INDEX idx_registration_tokens_token ON public.employee_registration_tokens(token);

-- RLS
ALTER TABLE public.employee_registration_tokens ENABLE ROW LEVEL SECURITY;

-- Políticas: internos podem gerenciar tokens
CREATE POLICY "Internal users can manage registration tokens"
ON public.employee_registration_tokens
FOR ALL
TO authenticated
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));

-- Função para validar token (pública, usada no cadastro)
CREATE OR REPLACE FUNCTION public.validate_registration_token(p_token VARCHAR)
RETURNS TABLE(company_id UUID, company_name VARCHAR, is_valid BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.company_id,
    c.razao_social::VARCHAR as company_name,
    (t.is_active AND (t.expires_at IS NULL OR t.expires_at > now()))::BOOLEAN as is_valid
  FROM employee_registration_tokens t
  JOIN companies c ON c.id = t.company_id
  WHERE t.token = p_token;
END;
$$;

-- Permitir acesso anônimo à função de validação
GRANT EXECUTE ON FUNCTION public.validate_registration_token TO anon;

-- Política para inserção anônima de funcionários via token válido
CREATE POLICY "Anyone can insert employee with valid token"
ON public.employees
FOR INSERT
TO anon
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.employee_registration_tokens t
    WHERE t.company_id = employees.company_id
      AND t.is_active = true
      AND (t.expires_at IS NULL OR t.expires_at > now())
  )
);

-- Trigger para updated_at
CREATE TRIGGER update_registration_tokens_updated_at
BEFORE UPDATE ON public.employee_registration_tokens
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();