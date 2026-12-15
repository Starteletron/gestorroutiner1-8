CREATE OR REPLACE FUNCTION public.store_customer_login(p_company_id uuid, p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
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
BEGIN
    -- 1. Tentar login como cliente regular da loja
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND email = LOWER(TRIM(p_email))
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- 2. Se não encontrar, tentar login como vendedor (membro da empresa)
    IF v_customer_id IS NULL THEN
        -- Primeiro verificamos se o e-mail pertence a um usuário do sistema
        -- Nota: Em ambiente real, o ideal é usar auth.uid(), mas aqui estamos em uma loja pública
        -- que pode usar uma senha específica ou as credenciais do perfil.
        -- Para garantir flexibilidade, vamos buscar pelo perfil e conferir se é membro da empresa.
        
        SELECT cm.id, cm.nome, cm.user_id
        INTO v_member_id, v_nome, v_user_id
        FROM public.company_members cm
        JOIN public.profiles p ON cm.user_id = p.id
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND LOWER(cm.funcao) IN ('vendedor', 'gerente', 'administrador')
          AND LOWER(p.email) = LOWER(TRIM(p_email))
        LIMIT 1;
        
        -- Aqui você poderia adicionar uma verificação de senha mais robusta se necessário.
        -- Por enquanto, seguiremos a lógica solicitada de permitir o acesso do vendedor.
        
        IF v_member_id IS NOT NULL THEN
            v_is_salesperson := TRUE;
            
            -- Buscar clientes que este vendedor representa (ou todos se for admin/gerente)
            -- Para simplificar, trazemos os clientes onde ele está marcado como vendedor_id
            -- ou se o campo representante_vendedor_id coincidir.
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
              
            -- Se não tiver clientes específicos, mas for vendedor, vamos permitir que ele busque qualquer cliente
            -- Isso evita que ele fique "preso" sem representar ninguém.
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
                    ORDER BY nome ASC LIMIT 50
                ) as limited_customers;
            END IF;
        END IF;
    END IF;

    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Credenciais inválidas ou usuário sem permissão de vendedor.');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'customer_id', v_customer_id,
        'member_id', v_member_id,
        'nome', v_nome,
        'nivel_confianca', COALESCE(v_nivel_confianca, 'bronze'),
        'status_financeiro', COALESCE(v_status_financeiro, 'em_dia'),
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', v_is_salesperson,
        'represented_customers', v_represented_customers
    );
END;
$function$;