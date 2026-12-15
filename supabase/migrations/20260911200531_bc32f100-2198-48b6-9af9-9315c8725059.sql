CREATE OR REPLACE FUNCTION public.sync_lavajato_order_financial_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.sale_id IS DISTINCT FROM OLD.sale_id
     AND NEW.sale_id IS NOT NULL
     AND (NEW.fim_at IS NULL OR NEW.status NOT IN ('aguardando_retirada', 'finalizada')) THEN
    RAISE EXCEPTION 'A conta a receber só pode ser gerada após a finalização do serviço.';
  END IF;

  IF NEW.status = 'cancelada'
     AND OLD.status IS DISTINCT FROM 'cancelada'
     AND NEW.sale_id IS NOT NULL THEN
    UPDATE public.sales
       SET status = 'cancelada', updated_at = now()
     WHERE id = NEW.sale_id
       AND company_id = NEW.company_id;

    DELETE FROM public.company_financial_transactions
     WHERE company_id = NEW.company_id
       AND reference_type = 'sale'
       AND reference_id = NEW.sale_id
       AND status <> 'pago';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_lavajato_order_financial_status ON public.lavajato_orders;
CREATE TRIGGER trg_sync_lavajato_order_financial_status
BEFORE UPDATE OF status, sale_id ON public.lavajato_orders
FOR EACH ROW
EXECUTE FUNCTION public.sync_lavajato_order_financial_status();