CREATE OR REPLACE FUNCTION public.delete_lavajato_sale(_order_id uuid, _company_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _order public.lavajato_orders%ROWTYPE;
  _payment_ids uuid[];
BEGIN
  SELECT *
  INTO _order
  FROM public.lavajato_orders
  WHERE id = _order_id
    AND company_id = _company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda do Lava-Jato não encontrada nesta empresa.';
  END IF;

  IF NOT public.can_access_company(auth.uid(), _company_id) THEN
    RAISE EXCEPTION 'Você não tem permissão para excluir esta venda.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.fiscal_invoices
    WHERE company_id = _company_id
      AND origin_type = 'lavajato'
      AND origin_id = _order_id
      AND status = 'authorized'
      AND canceled_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Esta venda possui NFS-e autorizada. Cancele a nota fiscal antes de excluir a venda.';
  END IF;

  DELETE FROM public.fiscal_invoices
  WHERE company_id = _company_id
    AND origin_type = 'lavajato'
    AND origin_id = _order_id;

  IF _order.sale_id IS NOT NULL THEN
    SELECT coalesce(array_agg(id), ARRAY[]::uuid[])
    INTO _payment_ids
    FROM public.sale_receivable_payments
    WHERE company_id = _company_id
      AND sale_id = _order.sale_id;

    DELETE FROM public.company_financial_transactions
    WHERE company_id = _company_id
      AND (
        (reference_type = 'sale' AND reference_id = _order.sale_id)
        OR
        (reference_type = 'sale_payment' AND reference_id = ANY(_payment_ids))
      );

    DELETE FROM public.merchandise_loan_items
    WHERE loan_id IN (
      SELECT id FROM public.merchandise_loans WHERE sale_id = _order.sale_id
    );

    DELETE FROM public.merchandise_loans
    WHERE sale_id = _order.sale_id;

    DELETE FROM public.sales
    WHERE id = _order.sale_id
      AND company_id = _company_id;
  END IF;

  DELETE FROM public.lavajato_orders
  WHERE id = _order_id
    AND company_id = _company_id;

  RETURN jsonb_build_object('deleted', true, 'order_id', _order_id, 'sale_id', _order.sale_id);
END;
$$;

REVOKE ALL ON FUNCTION public.delete_lavajato_sale(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_lavajato_sale(uuid, uuid) TO authenticated, service_role;