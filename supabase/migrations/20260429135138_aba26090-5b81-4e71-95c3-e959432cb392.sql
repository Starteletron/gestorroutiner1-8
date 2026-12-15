CREATE OR REPLACE FUNCTION public.login_site_v2(p_email text, p_password text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
    v_user_id uuid;
    v_company_id uuid;
    v_password_hash text;
    v_type text;
    v_acesso_habilitado boolean;
    v_nome text;
    v_status_financeiro text;
    v_categorias_visiveis text[];
    v_is_salesperson boolean;
    v_represented_customers uuid[];
BEGIN
    -- 1. Tentar encontrar nos clientes do PDV (loja externa)
    SELECT id, company_id, password_hash, 'customer', acesso_site_habilitado, nome
    INTO v_user_id, v_company_id, v_password_hash, v_type, v_acesso_habilitado, v_nome
    FROM public.pdv_customers
    WHERE email = p_email AND status = 'ativo';

    -- 2. Se não encontrou, tentar nos membros da empresa (gestor/vendedor/colaborador)
    IF v_user_id IS NULL THEN
        SELECT user_id, company_id, password_hash, 'member', acesso_site_habilitado, nome
        INTO v_user_id, v_company_id, v_password_hash, v_type, v_acesso_habilitado, v_nome
        FROM public.company_members
        WHERE email = p_email AND status = 'ativo';
    END IF;

    -- Se não encontrou usuário
    IF v_user_id IS NULL THEN
        RETURN json_build_object('error', 'Usuário não encontrado ou inativo');
    END IF;

    -- Se acesso ao site não está habilitado
    IF v_acesso_habilitado IS NOT TRUE THEN
        RETURN json_build_object('error', 'Acesso ao site não habilitado para este usuário');
    END IF;

    -- Se não tem password_hash no site, tenta usar o password_hash do auth.users (senha do gestor)
    IF v_password_hash IS NULL THEN
        SELECT encrypted_password INTO v_password_hash
        FROM auth.users
        WHERE email = p_email;
    END IF;

    -- Verificar senha usando extensao crypt
    IF v_password_hash IS NULL OR extensions.crypt(p_password, v_password_hash) != v_password_hash THEN
        RETURN json_build_object('error', 'Senha incorreta');
    END IF;

    -- Buscar informações da empresa
    SELECT status_financeiro, categorias_produto_visiveis
    INTO v_status_financeiro, v_categorias_visiveis
    FROM public.companies
    WHERE id = v_company_id;

    -- Se for membro, verificar se é vendedor
    IF v_type = 'member' THEN
        SELECT is_salesperson, represented_customers
        INTO v_is_salesperson, v_represented_customers
        FROM public.company_members
        WHERE user_id = v_user_id AND company_id = v_company_id;
    END IF;

    -- Retornar dados do login
    RETURN json_build_object(
        'user_id', v_user_id,
        'company_id', v_company_id,
        'type', v_type,
        'nome', v_nome,
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', COALESCE(v_is_salesperson, false),
        'represented_customers', v_represented_customers
    );
END;
$function$;