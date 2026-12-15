
CREATE OR REPLACE FUNCTION public.get_company_branches(p_company_id uuid)
RETURNS TABLE(
  id uuid,
  razao_social text,
  nome_fantasia text,
  cnpj text,
  endereco_cidade text,
  endereco_uf text,
  telefone text,
  email text,
  status text,
  regime_tributario text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    c.id,
    c.razao_social,
    c.nome_fantasia,
    c.cnpj,
    c.endereco_cidade,
    c.endereco_uf,
    c.telefone,
    c.email,
    c.status,
    c.regime_tributario
  FROM public.companies c
  WHERE c.matriz_id = p_company_id
    AND public.can_access_company(auth.uid(), p_company_id)
  ORDER BY c.razao_social;
$$;
