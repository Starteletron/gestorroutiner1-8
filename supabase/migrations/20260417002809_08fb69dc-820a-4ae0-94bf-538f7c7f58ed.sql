
ALTER TABLE public.store_orders
  ADD COLUMN IF NOT EXISTS retirada_recebedor_nome text,
  ADD COLUMN IF NOT EXISTS retirada_recebedor_cpf text,
  ADD COLUMN IF NOT EXISTS retirada_recebedor_rg text,
  ADD COLUMN IF NOT EXISTS retirada_veiculo_placa text,
  ADD COLUMN IF NOT EXISTS retirada_veiculo_modelo text,
  ADD COLUMN IF NOT EXISTS retirada_veiculo_cor text,
  ADD COLUMN IF NOT EXISTS retirada_dados_preenchidos_em timestamptz;

CREATE OR REPLACE FUNCTION public.submit_store_order_pickup_data(
  p_company_id uuid,
  p_customer_id uuid,
  p_order_number text,
  p_recebedor_nome text,
  p_recebedor_cpf text,
  p_recebedor_rg text DEFAULT NULL,
  p_veiculo_placa text DEFAULT NULL,
  p_veiculo_modelo text DEFAULT NULL,
  p_veiculo_cor text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_recebedor_nome IS NULL OR length(trim(p_recebedor_nome)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nome do recebedor é obrigatório');
  END IF;
  IF p_recebedor_cpf IS NULL OR length(trim(p_recebedor_cpf)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'CPF do recebedor é obrigatório');
  END IF;

  -- Verify the customer owns this order
  SELECT COUNT(*) INTO v_count
  FROM public.store_orders
  WHERE company_id = p_company_id
    AND customer_id = p_customer_id
    AND order_number = p_order_number
    AND forma_entrega = 'retirada';

  IF v_count = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pedido não encontrado');
  END IF;

  UPDATE public.store_orders
  SET
    retirada_recebedor_nome = trim(p_recebedor_nome),
    retirada_recebedor_cpf = trim(p_recebedor_cpf),
    retirada_recebedor_rg = NULLIF(trim(COALESCE(p_recebedor_rg, '')), ''),
    retirada_veiculo_placa = NULLIF(trim(COALESCE(p_veiculo_placa, '')), ''),
    retirada_veiculo_modelo = NULLIF(trim(COALESCE(p_veiculo_modelo, '')), ''),
    retirada_veiculo_cor = NULLIF(trim(COALESCE(p_veiculo_cor, '')), ''),
    retirada_dados_preenchidos_em = now(),
    updated_at = now()
  WHERE company_id = p_company_id
    AND customer_id = p_customer_id
    AND order_number = p_order_number
    AND forma_entrega = 'retirada';

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_store_order_pickup_data(uuid, uuid, text, text, text, text, text, text, text) TO anon, authenticated;
