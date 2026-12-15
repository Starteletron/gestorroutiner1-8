CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_customer RECORD;
BEGIN
  SELECT id, nome, email, nivel_confianca, senha_loja, status_financeiro, categorias_produto_visiveis
  INTO v_customer
  FROM public.pdv_customers
  WHERE company_id = p_company_id
    AND LOWER(email) = LOWER(p_email)
    AND ativo = true
  LIMIT 1;

  IF v_customer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cliente não encontrado');
  END IF;

  IF v_customer.senha_loja IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso não configurado. Entre em contato com a loja.');
  END IF;

  IF v_customer.senha_loja != p_senha THEN
    RETURN jsonb_build_object('success', false, 'error', 'Senha incorreta');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer.id,
    'nome', v_customer.nome,
    'nivel_confianca', COALESCE(v_customer.nivel_confianca, ''),
    'status_financeiro', COALESCE(v_customer.status_financeiro, 'em_dia'),
    'categorias_produto_visiveis', COALESCE(to_jsonb(v_customer.categorias_produto_visiveis), '[]'::jsonb)
  );
END;
$function$;