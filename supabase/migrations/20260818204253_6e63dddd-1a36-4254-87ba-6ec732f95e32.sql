-- Criar tabelas para controle de retornos se não existirem
CREATE TABLE IF NOT EXISTS public.warehouse_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    expedition_id UUID REFERENCES public.warehouse_expeditions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID REFERENCES auth.users(id),
    notes TEXT
);

CREATE TABLE IF NOT EXISTS public.warehouse_return_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID REFERENCES public.warehouse_returns(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    quantity NUMERIC NOT NULL,
    serial_number_ids UUID[] -- Se aplicável
);

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.warehouse_returns TO authenticated;
GRANT ALL ON public.warehouse_returns TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.warehouse_return_items TO authenticated;
GRANT ALL ON public.warehouse_return_items TO service_role;

ALTER TABLE public.warehouse_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_return_items ENABLE ROW LEVEL SECURITY;

-- Políticas básicas (ajustar conforme necessário)
DROP POLICY IF EXISTS "Users can view their company returns" ON public.warehouse_returns;
CREATE POLICY "Users can view their company returns" ON public.warehouse_returns
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users can insert company returns" ON public.warehouse_returns;
CREATE POLICY "Users can insert company returns" ON public.warehouse_returns
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view their company return items" ON public.warehouse_return_items;
CREATE POLICY "Users can view their company return items" ON public.warehouse_return_items
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users can insert company return items" ON public.warehouse_return_items;
CREATE POLICY "Users can insert company return items" ON public.warehouse_return_items
    FOR INSERT TO authenticated WITH CHECK (true);

-- Função RPC para processar o retorno de forma atômica
CREATE OR REPLACE FUNCTION public.process_merchandise_return(
    p_expedition_id UUID,
    p_items JSONB,
    p_user_id UUID,
    p_company_id UUID,
    p_notes TEXT DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
    v_return_id UUID;
    v_item RECORD;
BEGIN
    -- 1. Criar registro de retorno
    INSERT INTO public.warehouse_returns (company_id, expedition_id, created_by, notes)
    VALUES (p_company_id, p_expedition_id, p_user_id, p_notes)
    RETURNING id INTO v_return_id;

    -- 2. Iterar itens para retorno
    FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id UUID, quantity NUMERIC, serial_number_ids UUID[]) LOOP
        
        -- Inserir item retornado
        INSERT INTO public.warehouse_return_items (return_id, product_id, quantity, serial_number_ids)
        VALUES (v_return_id, v_item.product_id, v_item.quantity, v_item.serial_number_ids);

        -- Incrementar o estoque do produto
        UPDATE public.products 
        SET stock_quantity = stock_quantity + v_item.quantity
        WHERE id = v_item.product_id;

        -- Se houver Serial Numbers, disponibilizá-los
        IF v_item.serial_number_ids IS NOT NULL AND array_length(v_item.serial_number_ids, 1) > 0 THEN
            -- No controle de SN
            UPDATE public.standalone_serials
            SET status = 'disponivel'
            WHERE id = ANY(v_item.serial_number_ids);
            
            -- No controle de SN legado (se houver correspondência de IDs)
            UPDATE public.product_serial_numbers
            SET status = 'disponivel'
            WHERE id = ANY(v_item.serial_number_ids);
        END IF;

        -- Registrar movimento de estoque (tipo Entrada)
        INSERT INTO public.stock_movements (company_id, product_id, type, quantity, notes, reference_id, created_by)
        VALUES (p_company_id, v_item.product_id, 'entrada', v_item.quantity, COALESCE(p_notes, 'Retorno de mercadoria (Expedição)'), p_expedition_id, p_user_id);

    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
