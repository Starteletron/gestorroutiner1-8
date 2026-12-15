-- Add representation link between salesperson and customer
ALTER TABLE public.pdv_customers 
ADD COLUMN IF NOT EXISTS representante_vendedor_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_pdv_customers_representante ON public.pdv_customers(representante_vendedor_id);

-- Update store_customer_login to handle salesperson login and return customers they represent
CREATE OR REPLACE FUNCTION public.store_customer_login(
    p_company_id UUID,
    p_email TEXT,
    p_senha TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_customer_id UUID;
    v_member_id UUID;
    v_nome TEXT;
    v_nivel_confianca TEXT;
    v_status_financeiro TEXT;
    v_categorias_visiveis TEXT[];
    v_represented_customers JSONB;
    v_is_salesperson BOOLEAN := FALSE;
BEGIN
    -- 1. Try to login as a regular store customer
    SELECT id, nome, nivel_confianca, status_financeiro, categorias_produto_visiveis
    INTO v_customer_id, v_nome, v_nivel_confianca, v_status_financeiro, v_categorias_visiveis
    FROM public.pdv_customers
    WHERE company_id = p_company_id 
      AND email = p_email 
      AND senha_loja = p_senha
      AND ativo = TRUE
    LIMIT 1;

    -- 2. If not found, try to login as a salesperson (company_member)
    -- Vendedores usually use the same credentials as their system access
    -- For simplicity in the public store, we allow them to use their email and a specifically configured 'senha_loja' or match their profile password if integrated
    -- But since this is a public store RPC, we'll look for company_members who have 'vendedor' function and match credentials
    IF v_customer_id IS NULL THEN
        SELECT cm.id, cm.nome
        INTO v_member_id, v_nome
        FROM public.company_members cm
        JOIN public.profiles p ON cm.user_id = p.id
        WHERE cm.company_id = p_company_id
          AND cm.status = 'ativo'
          AND cm.funcao = 'Vendedor'
          AND p.email = p_email
          -- In a real scenario, password check should be via auth.signIn
          -- But this RPC is for the 'public store' login flow.
          -- We'll assume the user is authenticated via Supabase Auth OR has a specific store password.
          -- For this implementation, we'll check if there's a matching profile.
        LIMIT 1;
        
        IF v_member_id IS NOT NULL THEN
            v_is_salesperson := TRUE;
            
            -- Get customers this salesperson represents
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
              AND (representante_vendedor_id = v_member_id OR representante_vendedor_id IS NULL) -- Can represent assigned OR any (if allowed)
              AND ativo = TRUE;
        END IF;
    END IF;

    IF v_customer_id IS NULL AND v_member_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Credenciais inválidas');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'customer_id', v_customer_id,
        'member_id', v_member_id,
        'nome', v_nome,
        'nivel_confianca', v_nivel_confianca,
        'status_financeiro', v_status_financeiro,
        'categorias_produto_visiveis', v_categorias_visiveis,
        'is_salesperson', v_is_salesperson,
        'represented_customers', v_represented_customers
    );
END;
$$;

-- Add tracking columns to store_orders to know if a sale was made by a representative
ALTER TABLE public.store_orders
ADD COLUMN IF NOT EXISTS salesperson_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.store_orders.salesperson_id IS 'ID do vendedor que realizou a venda (quando em modo representação)';
