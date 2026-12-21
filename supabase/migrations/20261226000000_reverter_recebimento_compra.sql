-- Reversão segura de recebimento de compra (estorno de estoque + limpeza dos registros de recebimento).
-- Não apaga o histórico de movimentações: lança um estorno (ajuste negativo) para cada entrada gerada pela compra.

CREATE OR REPLACE FUNCTION public.revert_purchase_receiving(p_purchase_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_purchase record;
  v_mov record;
  v_reverted_qty numeric := 0;
  v_movs int := 0;
  v_sns int := 0;
BEGIN
  SELECT * INTO v_purchase FROM public.purchases WHERE id = p_purchase_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compra não encontrada';
  END IF;

  -- 1) Estorna no estoque as entradas geradas por esta compra (compra/importação),
  --    descontando estornos já lançados anteriormente (idempotente).
  FOR v_mov IN
    SELECT product_id, company_id,
           SUM(CASE WHEN type IN ('compra', 'importacao') AND quantity > 0 THEN quantity ELSE 0 END)
             - SUM(CASE WHEN type = 'ajuste' AND quantity < 0 THEN ABS(quantity) ELSE 0 END) AS qty,
           MAX(unit_cost) AS unit_cost
    FROM public.stock_movements
    WHERE reference_id = p_purchase_id
      AND type IN ('compra', 'importacao', 'ajuste')
    GROUP BY product_id, company_id
    HAVING SUM(CASE WHEN type IN ('compra', 'importacao') AND quantity > 0 THEN quantity ELSE 0 END)
         - SUM(CASE WHEN type = 'ajuste' AND quantity < 0 THEN ABS(quantity) ELSE 0 END) > 0
  LOOP
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, unit_cost, reference_id, created_by, notes)
    VALUES (
      v_mov.company_id,
      v_mov.product_id,
      'ajuste',
      -ABS(v_mov.qty),
      v_mov.unit_cost,
      p_purchase_id,
      auth.uid(),
      'Estorno de recebimento da compra NF ' || COALESCE(v_purchase.invoice_number, LEFT(p_purchase_id::text, 8))
    );
    v_reverted_qty := v_reverted_qty + ABS(v_mov.qty);
    v_movs := v_movs + 1;
  END LOOP;

  -- 2) Remove números de série registrados no recebimento (somente os ainda disponíveis)
  DELETE FROM public.product_serial_numbers psn
  USING public.purchase_receiving pr
  WHERE pr.purchase_id = p_purchase_id
    AND psn.product_id = pr.product_id
    AND psn.company_id = pr.company_id
    AND psn.serial_number = ANY(pr.serial_numbers)
    AND psn.status = 'disponivel';
  GET DIAGNOSTICS v_sns = ROW_COUNT;

  -- 3) Remove os registros de recebimento da compra
  DELETE FROM public.purchase_receiving WHERE purchase_id = p_purchase_id;

  -- 4) Zera as quantidades recebidas dos itens
  UPDATE public.purchase_items SET received_quantity = 0 WHERE purchase_id = p_purchase_id;

  -- 5) Volta o status da compra para "pedido_feito"
  UPDATE public.purchases SET status = 'pedido_feito' WHERE id = p_purchase_id;

  INSERT INTO public.purchase_status_history (purchase_id, status, observacao, changed_by)
  VALUES (
    p_purchase_id,
    'pedido_feito',
    'Recebimento revertido manualmente (estorno de estoque)',
    auth.uid()
  );

  RETURN jsonb_build_object(
    'purchase_id', p_purchase_id,
    'movimentos_estornados', v_movs,
    'quantidade_estornada', v_reverted_qty,
    'serial_numbers_removidos', v_sns
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.revert_purchase_receiving(uuid) TO authenticated;

-- Reverte o recebimento da nota 10024 da empresa SKYLINK (se existir e tiver recebimento)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.id
    FROM public.purchases p
    JOIN public.companies c ON c.id = p.company_id
    WHERE p.invoice_number ILIKE '%10024%'
      AND c.name ILIKE '%SKYLINK%'
  LOOP
    PERFORM public.revert_purchase_receiving(r.id);
  END LOOP;
END $$;
