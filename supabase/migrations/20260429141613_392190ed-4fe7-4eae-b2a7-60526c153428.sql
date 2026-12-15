-- Corrigir e Atualizar a função store_customer_login
CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_estoques_visiveis TEXT[];
    v_unidades_visiveis TEXT[];
    v_produtos_pre_vendas BOOLEAN;
    v_produtos_pos_vendas BOOLEAN;
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
    v_user_id UUID;
    v_access_enabled BOOLEAN;
    v_stored_senha_loja TEXT;
    v_is_password_correct BOOLEAN := FALSE;
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis, 
           estoques_visiveis, unidades_visiveis, produtos_pre_vendas, produtos_pos_vendas, acesso_site_habilitado
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis, 
         v_estoques_visiveis, v_unidades_visiveis, v_produtos_pre_vendas, v_produtos_pos_vendas, v_access_enabled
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
        SELECT cm.id, cm.nome, cm.user_id, cm.acesso_site_habilitado, cm.senha_loja,
               cm.categorias_produto_visiveis, cm.estoques_visiveis, cm.unidades_visiveis, 
               cm.produtos_pre_vendas, cm.produtos_pos_vendas
        INTO v_member_id, v_nome, v_user_id, v_access_enabled, v_stored_senha_loja,
             v_categorias_visiveis, v_estoques_visiveis, v_unidades_visiveis, 
             v_produtos_pre_vendas, v_produtos_pos_vendas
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

            -- Lógica de verificação de senha para membros
            IF v_stored_senha_loja IS NOT NULL AND v_stored_senha_loja = p_senha THEN
                v_is_password_correct := TRUE;
            ELSIF (v_stored_senha_loja IS NULL OR v_stored_senha_loja = '') AND v_user_id IS NOT NULL THEN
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
                'categorias_produto_visiveis', categorias_produto_visiveis,
                'estoques_visiveis', estoques_visiveis,
                'unidades_visiveis', unidades_visiveis,
                'produtos_pre_vendas', produtos_pre_vendas,
                'produtos_pos_vendas', produtos_pos_vendas
            ))
            INTO v_represented_customers
            FROM public.pdv_customers
            WHERE company_id = p_company_id
              AND (vendedor_id = v_member_id OR representante_vendedor_id = v_member_id)
              AND ativo = TRUE;
              
            -- Fallback para vendedores sem clientes específicos
            IF v_represented_customers IS NULL THEN
                 SELECT jsonb_agg(jsonb_build_object(
                    'id', id,
                    'nome', nome,
                    'nivel_confianca', COALESCE(nivel_confianca, 'bronze'),
                    'status_financeiro', COALESCE(status_financeiro, 'em_dia'),
                    'categorias_produto_visiveis', categorias_produto_visiveis,
                    'estoques_visiveis', estoques_visiveis,
                    'unidades_visiveis', unidades_visiveis,
                    'produtos_pre_vendas', produtos_pre_vendas,
                    'produtos_pos_vendas', produtos_pos_vendas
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

    -- Retorno final
    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Usuário não encontrado.');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'user', jsonb_build_object(
            'id', COALESCE(v_customer_id, v_member_id),
            'nome', v_nome,
            'email', p_email,
            'tipo', CASE WHEN v_member_id IS NOT NULL THEN 'colaborador' ELSE 'cliente' END
        ),
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_visiveis', v_categorias_visiveis,
        'estoques_visiveis', v_estoques_visiveis,
        'unidades_visiveis', v_unidades_visiveis,
        'produtos_pre_vendas', COALESCE(v_produtos_pre_vendas, FALSE),
        'produtos_pos_vendas', COALESCE(v_produtos_pos_vendas, FALSE),
        'is_salesperson', COALESCE(v_is_salesperson, FALSE),
        'represented_customers', v_represented_customers
    );
END;
$function$;

-- Função para buscar contagem de seriais filtrada por unidades permitidas
CREATE OR REPLACE FUNCTION public.get_filtered_product_serial_counts(
    p_company_id uuid, 
    p_warehouse_ids text[] DEFAULT NULL
)
 RETURNS TABLE(product_id uuid, available_count bigint, in_kit_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        psn.product_id,
        COUNT(*) FILTER (WHERE psn.status = 'disponivel') as available_count,
        COUNT(*) FILTER (WHERE psn.status = 'em_kit') as in_kit_count
    FROM product_serial_numbers psn
    LEFT JOIN warehouses w ON psn.warehouse_id = w.id
    WHERE psn.company_id = p_company_id
      AND psn.status IN ('disponivel', 'em_kit')
      AND (
          p_warehouse_ids IS NULL 
          OR array_length(p_warehouse_ids, 1) IS NULL 
          OR psn.warehouse_id::text = ANY(p_warehouse_ids)
          OR w.nome = ANY(p_warehouse_ids)
      )
    GROUP BY psn.product_id;
END;
$function$;
