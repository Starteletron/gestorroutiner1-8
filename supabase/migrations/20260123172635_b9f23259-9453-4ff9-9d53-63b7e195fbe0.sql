
-- Corrigir a função is_super_admin que foi criada com erro
-- Primeiro dropar e recriar sem usar o novo valor do enum diretamente
DROP FUNCTION IF EXISTS public.is_super_admin(uuid);

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role::text = 'super_admin'
  );
END;
$$;

-- Atualizar as políticas que dependem da função corrigida
-- Já foram criadas, apenas precisamos garantir que funcionem
