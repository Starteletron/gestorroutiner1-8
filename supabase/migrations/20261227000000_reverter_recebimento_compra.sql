-- Reversão de recebimento de compra (estorno de estoque + limpeza dos recebimentos)
-- Reexecução segura: pode rodar várias vezes sem duplicar estornos.

CREATE OR REPLACE FUNCTION public.revert_purchase_receiving(p_purchase_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_purchase        public.purchases%ROWTYPE;
  v_estorno_total   numeric := 0;
  v_itens_revert    integer := 0;
  v_rec_removidos   integer := 0;
  v_sns_removidos   integer := 0;
  v_rec             record;
  v_mov             record;
  v_net             numeric;
  v_sn              text;
BEGIN
  SELECT * INTO v_purchase FROM public.purchases WHERE id = p_purchase_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compra % não encontrada', p_purchase_id;
  END IF;

  -- 1) Estorno de estoque: só estorna o que efetivamente entrou (entradas compra/importacao
  --    menos estornos já lançados para esta compra). Nunca estorna em dobro.
  FOR v_mov IN
    SELECT sm.product_id,
           SUM(CASE WHEN sm.type IN ('compra', 'importacao') THEN sm.quantity ELSE 0 END)
             + SUM(CASE WHEN sm.type = 'ajuste' THEN sm.quantity ELSE 0 END) AS saldo_entrada,
           MAX(sm.unit_cost) AS unit_cost
    FROM public.stock_movements sm
    WHERE sm.reference_id = p_purchase_id
      AND sm.type IN ('compra', 'importacao', 'ajuste')
    GROUP BY sm.product_id
  LOOP
    v_net := COALESCE(v_mov.saldo_entrada, 0);
    IF v_net > 0 THEN
      INSERT INTO public.stock_movements (
        company_id, product_id, type, quantity, unit_cost, reference_id, notes
      ) VALUES (
        v_purchase.company_id,
        v_mov.product_id,
        'ajuste',
        -v_net,
        v_mov.unit_cost,
        p_purchase_id,
        'Estorno de recebimento revertido manualmente (nota ' || COALESCE(v_purchase.invoice_number, '') || ')'
      );
      v_estorno_total := v_estorno_total + v_net;
    END IF;
  END LOOP;

  -- 2) Remove números de série ainda disponíveis que foram registrados neste recebimento
  FOR v_rec IN
    SELECT product_id, serial_numbers
    FROM public.purchase_receiving
    WHERE purchase_id = p_purchase_id
      AND serial_numbers IS NOT NULL
  LOOP
    IF jsonb_typeof(to_jsonb(v_rec.serial_numbers)) = 'array' THEN
      FOR v_sn IN
        SELECT jsonb_array_elements_text(to_jsonb(v_rec.serial_numbers))
      LOOP
        IF v_sn IS NOT NULL AND btrim(v_sn) <> '' THEN
          DELETE FROM public.product_serial_numbers
          WHERE product_id = v_rec.product_id
            AND serial_number = v_sn
            AND status = 'disponivel';
          v_sns_removidos := v_sns_removidos + 1;
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  -- 3) Remove os registros de recebimento da compra
  DELETE FROM public.purchase_receiving WHERE purchase_id = p_purchase_id;
  GET DIAGNOSTICS v_rec_removidos = ROW_COUNT;

  -- 4) Zera as quantidades recebidas dos itens
  UPDATE public.purchase_items
     SET received_quantity = 0
   WHERE purchase_id = p_purchase_id
     AND COALESCE(received_quantity, 0) <> 0;
  GET DIAGNOSTICS v_itens_revert = ROW_COUNT;

  -- 5) Volta o status da compra para pendente de recebimento
  UPDATE public.purchases
     SET status = 'pedido_feito',
         data_recebimento = NULL,
         updated_at = now()
   WHERE id = p_purchase_id;

  -- 6) Registra no histórico de status
  INSERT INTO public.purchase_status_history (purchase_id, status, observacao)
  VALUES (
    p_purchase_id,
    'pedido_feito',
    'Recebimento revertido manualmente (estorno de estoque: ' || v_estorno_total || ' un)'
  );

  RETURN jsonb_build_object(
    'purchase_id', p_purchase_id,
    'quantidade_estornada', v_estorno_total,
    'itens_revertidos', v_itens_revert,
    'recebimentos_removidos', v_rec_removidos,
    'serial_numbers_removidos', v_sns_removidos
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.revert_purchase_receiving(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_purchase_receiving(uuid) TO service_role;

-- Executa a reversão da nota 10024 da empresa SKYLINK (se ainda houver recebimento registrado).
DO $$
DECLARE
  v_purchase_id uuid;
  v_res jsonb;
BEGIN
  SELECT p.id INTO v_purchase_id
  FROM public.purchases p
  JOIN public.companies c ON c.id = p.company_id
  WHERE (c.razao_social ILIKE '%SKYLINK%' OR COALESCE(c.nome_fantasia, '') ILIKE '%SKYLINK%')
    AND p.invoice_number = '10024'
  ORDER BY p.created_at DESC
  LIMIT 1;

  IF v_purchase_id IS NOT NULL THEN
    v_res := public.revert_purchase_receiving(v_purchase_id);
    RAISE NOTICE 'Reversão nota 10024 SKYLINK: %', v_res;
  ELSE
    RAISE NOTICE 'Nota 10024 da SKYLINK não encontrada — nada a reverter.';
  END IF;
END;
$$;
