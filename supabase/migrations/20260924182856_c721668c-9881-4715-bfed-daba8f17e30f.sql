CREATE OR REPLACE FUNCTION public.update_lavajato_order_addons(
  _order_id uuid,
  _company_id uuid,
  _addons jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _order public.lavajato_orders%ROWTYPE;
  _subtotal numeric;
  _discount numeric;
  _total numeric;
BEGIN
  IF NOT public.can_access_company(auth.uid(), _company_id) THEN
    RAISE EXCEPTION 'Você não tem acesso a esta empresa.';
  END IF;

  SELECT * INTO _order
  FROM public.lavajato_orders
  WHERE id = _order_id AND company_id = _company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lavagem não encontrada nesta empresa.';
  END IF;

  IF _order.sale_id IS NOT NULL THEN
    RAISE EXCEPTION 'Não é possível alterar adicionais após registrar o pagamento.';
  END IF;

  DELETE FROM public.lavajato_order_items
  WHERE order_id = _order_id
    AND company_id = _company_id
    AND tipo = 'adicional';

  INSERT INTO public.lavajato_order_items (
    order_id, company_id, tipo, addon_id, product_id, nome,
    quantidade, preco_unitario, total
  )
  SELECT
    _order_id,
    _company_id,
    'adicional',
    item.addon_id,
    item.product_id,
    item.nome,
    GREATEST(item.quantidade, 1),
    GREATEST(item.preco_unitario, 0),
    GREATEST(item.quantidade, 1) * GREATEST(item.preco_unitario, 0)
  FROM jsonb_to_recordset(COALESCE(_addons, '[]'::jsonb)) AS item(
    addon_id uuid,
    product_id uuid,
    nome text,
    quantidade numeric,
    preco_unitario numeric
  )
  WHERE item.addon_id IS NOT NULL
    AND item.nome IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.lavajato_addons addon
      WHERE addon.id = item.addon_id
        AND addon.company_id = _company_id
    );

  SELECT COALESCE(SUM(total), 0)
  INTO _subtotal
  FROM public.lavajato_order_items
  WHERE order_id = _order_id AND company_id = _company_id;

  _discount := CASE
    WHEN _order.desconto_tipo = 'percentual'
      THEN (_subtotal * COALESCE(_order.desconto_valor, 0)) / 100
    ELSE COALESCE(_order.desconto_valor, 0)
  END;
  _total := GREATEST(_subtotal - _discount, 0);

  UPDATE public.lavajato_orders
  SET subtotal = _subtotal,
      total = _total,
      updated_at = now()
  WHERE id = _order_id AND company_id = _company_id;

  INSERT INTO public.lavajato_order_events (
    company_id, order_id, tipo, descricao, user_id
  ) VALUES (
    _company_id, _order_id, 'alteracao_adicionais',
    'Adicionais da lavagem atualizados', auth.uid()
  );

  RETURN jsonb_build_object(
    'order_id', _order_id,
    'subtotal', _subtotal,
    'total', _total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_lavajato_order_addons(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_lavajato_order_addons(uuid, uuid, jsonb) TO authenticated, service_role;