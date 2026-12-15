CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
    v_access_enabled BOOLEAN;
    v_stored_senha_loja TEXT;
    v_auth_user_id UUID;
    v_is_password_correct BOOLEAN := FALSE;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis, acesso_site_habilitado
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis, v_access_enabled
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND LOWER(email) = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- Se encontrou o cliente, verifica se o acesso está habilitado
    IF v_customer_id IS NOT NULL THEN
        IF NOT COALESCE(v_access_enabled, FALSE) THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este cliente.');
        END IF;
    END IF;

    -- 2. Se não encontrou cliente (ou senha não bateu), tentar login como membro da empresa
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome, cm.user_id, cm.acesso_site_habilitado, cm.senha_loja
        INTO v_member_id, v_nome, v_user_id, v_access_enabled, v_stored_senha_loja
        FROM public.company_members cm
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.email) = LOWER(TRIM(p_email))
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            -- Verifica se o acesso está habilitado
            IF NOT COALESCE(v_access_enabled, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Acesso ao site não habilitado para este colaborador.');
            END IF;

            -- Lógica de verificação de senha para membros:
            -- Prioridade 1: Senha específica da loja
            IF v_stored_senha_loja IS NOT NULL AND v_stored_senha_loja = p_senha THEN
                v_is_password_correct := TRUE;
            -- Prioridade 2: Senha do sistema principal (auth.users)
            ELSIF (v_stored_senha_loja IS NULL OR v_stored_senha_loja = '') AND v_user_id IS NOT NULL THEN
                -- Usamos extensions.crypt para comparar a senha enviada com o hash do Supabase Auth
                SELECT (encrypted_password = extensions.crypt(p_senha, encrypted_password))
                INTO v_is_password_correct
                FROM auth.users
                WHERE id = v_user_id;
            END IF;

            IF NOT COALESCE(v_is_password_correct, FALSE) THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'Senha inválida.');
            END IF;

            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa
            SELECT jsonb_agg(jsonb_build_object(
                'id', id,
                'nome', nome,
                'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                'categorias_produto_visiveis', categorias_produto_visiveis
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Se não tiver clientes específicos, permite buscar qualquer cliente (limitado a 50)
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis
                ))
                INTO v_represented_customers
                FROM (
                    SELECT * FROM public.pdv_customers 
                    WHERE company_id = p_company_id AND ativo = TRUE 
                    LIMIT 50
                ) sub;
            END IF;
        END IF;
    END IF;

    -- Se não encontrou nada
    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'E-mail ou senha inválidos.');
    END IF;

    -- Retornar dados do usuário
    RETURN jsonb_build_object(
        'success', TRUE,
        'id', COALESCE(v_customer_id, v_member_id),
        'nome', v_nome,
        'email', p_email,
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', COALESCE(v_is_salesperson, FALSE),
        'represented_customers', v_represented_customers
    );
END;
$function$;