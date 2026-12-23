-- Nota fiscal rejeitada ou cancelada devolve os pedidos para "Pendentes".
-- A nota cancelada continua aparecendo na coluna "Cancelados" (via fiscal_invoices).

CREATE OR REPLACE FUNCTION public.sync_canceled_invoice_to_origin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_canceled boolean;
BEGIN
  v_canceled := lower(coalesce(NEW.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado');
  IF NOT v_canceled THEN
    RETURN NEW;
  END IF;

  IF NEW.origin_id IS NOT NULL THEN
    -- Venda (PDV / balcão / Lava-Jato): volta para "Pendentes" para poder ser faturada de novo.
    UPDATE public.sales
       SET status = CASE
             WHEN lower(coalesce(status, '')) IN ('cancelada', 'cancelado') THEN 'concluida'
             ELSE status
           END,
           pipeline_stage = 'pendente',
           spedy_invoice_status = 'canceled'
     WHERE id = NEW.origin_id;

    UPDATE public.store_orders
       SET status = 'pendente',
           nota_fiscal_numero = NULL,
           nota_fiscal_url = NULL,
           updated_at = now()
     WHERE id = NEW.origin_id
       AND lower(coalesce(status, '')) NOT IN ('cancelado', 'cancelada');

    UPDATE public.lavajato_orders
       SET status = 'aguardando',
           nota_fiscal_numero = NULL,
           nota_fiscal_url = NULL,
           updated_at = now()
     WHERE id = NEW.origin_id
       AND lower(coalesce(status, '')) NOT IN ('cancelada', 'cancelado');
  END IF;

  RETURN NEW;
END;
$function$;

-- Nota rejeitada: o pedido volta para "Pendentes" e fica marcado como rejeitado.
CREATE OR REPLACE FUNCTION public.sync_rejected_invoice_to_origin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_rejected boolean;
BEGIN
  v_rejected := lower(coalesce(NEW.status, '')) IN ('rejected', 'rejeitada', 'rejeitado', 'denied', 'denegada', 'failed', 'error');
  IF NOT v_rejected THEN
    RETURN NEW;
  END IF;

  IF NEW.origin_id IS NOT NULL THEN
    UPDATE public.sales
       SET pipeline_stage = 'pendente',
           spedy_invoice_status = 'rejected'
     WHERE id = NEW.origin_id
       AND lower(coalesce(status, '')) NOT IN ('cancelada', 'cancelado');

    UPDATE public.store_orders
       SET status = 'pendente',
           nota_fiscal_numero = NULL,
           nota_fiscal_url = NULL,
           updated_at = now()
     WHERE id = NEW.origin_id
       AND lower(coalesce(status, '')) NOT IN ('cancelado', 'cancelada');

    UPDATE public.lavajato_orders
       SET status = 'aguardando',
           nota_fiscal_numero = NULL,
           nota_fiscal_url = NULL,
           updated_at = now()
     WHERE id = NEW.origin_id
       AND lower(coalesce(status, '')) NOT IN ('cancelada', 'cancelado');
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_rejected_invoice_to_origin ON public.fiscal_invoices;
CREATE TRIGGER trg_sync_rejected_invoice_to_origin
AFTER INSERT OR UPDATE OF status ON public.fiscal_invoices
FOR EACH ROW
EXECUTE FUNCTION public.sync_rejected_invoice_to_origin();

-- Corrige pedidos que já ficaram presos em "NF Emitida" com nota rejeitada.
UPDATE public.sales
   SET pipeline_stage = 'pendente'
 WHERE lower(coalesce(spedy_invoice_status, '')) IN ('rejected', 'rejeitada', 'rejeitado', 'denied', 'denegada', 'failed', 'error')
   AND lower(coalesce(pipeline_stage, '')) = 'nf_emitida';

-- Corrige vendas que foram para "Cancelados" apenas porque a nota foi cancelada.
UPDATE public.sales
   SET status = 'concluida',
       pipeline_stage = 'pendente'
 WHERE lower(coalesce(spedy_invoice_status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
   AND lower(coalesce(pipeline_stage, '')) = 'cancelado'
   AND lower(coalesce(status, '')) IN ('cancelada', 'cancelado');
