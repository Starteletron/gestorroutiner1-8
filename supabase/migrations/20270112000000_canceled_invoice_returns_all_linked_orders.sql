-- Nota fiscal cancelada/rejeitada devolve para "Pendentes" TODOS os pedidos
-- vinculados à nota — inclusive os pedidos unificados na mesma nota (mesmo
-- número), e não apenas o origin_id (que é só um dos pedidos do lote).

CREATE OR REPLACE FUNCTION public.sync_canceled_invoice_to_origin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_canceled boolean;
  v_number text;
BEGIN
  v_canceled := lower(coalesce(NEW.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado');
  IF NOT v_canceled THEN
    RETURN NEW;
  END IF;

  v_number := nullif(btrim(coalesce(NEW.invoice_number, '')), '');

  -- Pedido de origem (origin_id)
  IF NEW.origin_id IS NOT NULL THEN
    UPDATE public.sales
       SET pipeline_stage = 'pendente',
           status = CASE
             WHEN lower(coalesce(status, '')) IN ('cancelada', 'cancelado') THEN 'concluida'
             ELSE status
           END,
           spedy_invoice_status = 'canceled'
     WHERE id = NEW.origin_id;

    UPDATE public.store_orders
       SET status = 'pendente',
           pipeline_stage = 'pendente'
     WHERE id = NEW.origin_id;

    UPDATE public.lavajato_orders
       SET status = 'aguardando'
     WHERE id = NEW.origin_id;
  END IF;

  -- Todos os pedidos que receberam o mesmo número de nota (emissão unificada)
  IF v_number IS NOT NULL THEN
    UPDATE public.sales
       SET pipeline_stage = 'pendente',
           status = CASE
             WHEN lower(coalesce(status, '')) IN ('cancelada', 'cancelado') THEN 'concluida'
             ELSE status
           END,
           spedy_invoice_status = 'canceled'
     WHERE company_id = NEW.company_id
       AND (spedy_invoice_number = v_number OR nota_fiscal_numero = v_number);

    UPDATE public.store_orders
       SET status = 'pendente',
           pipeline_stage = 'pendente'
     WHERE company_id = NEW.company_id
       AND nota_fiscal_numero = v_number;

    UPDATE public.lavajato_orders
       SET status = 'aguardando'
     WHERE company_id = NEW.company_id
       AND nota_fiscal_numero = v_number;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_rejected_invoice_to_origin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_rejected boolean;
  v_number text;
BEGIN
  v_rejected := lower(coalesce(NEW.status, '')) IN ('rejected', 'rejeitada', 'rejeitado', 'denied', 'denegada', 'failed', 'error');
  IF NOT v_rejected THEN
    RETURN NEW;
  END IF;

  v_number := nullif(btrim(coalesce(NEW.invoice_number, '')), '');

  IF NEW.origin_id IS NOT NULL THEN
    UPDATE public.sales
       SET pipeline_stage = 'pendente',
           spedy_invoice_status = 'rejected'
     WHERE id = NEW.origin_id
       AND lower(coalesce(status, '')) NOT IN ('cancelada', 'cancelado');

    UPDATE public.store_orders
       SET status = 'pendente',
           pipeline_stage = 'pendente'
     WHERE id = NEW.origin_id;

    UPDATE public.lavajato_orders
       SET status = 'aguardando'
     WHERE id = NEW.origin_id;
  END IF;

  IF v_number IS NOT NULL THEN
    UPDATE public.sales
       SET pipeline_stage = 'pendente',
           spedy_invoice_status = 'rejected'
     WHERE company_id = NEW.company_id
       AND lower(coalesce(status, '')) NOT IN ('cancelada', 'cancelado')
       AND (spedy_invoice_number = v_number OR nota_fiscal_numero = v_number);

    UPDATE public.store_orders
       SET status = 'pendente',
           pipeline_stage = 'pendente'
     WHERE company_id = NEW.company_id
       AND nota_fiscal_numero = v_number;

    UPDATE public.lavajato_orders
       SET status = 'aguardando'
     WHERE company_id = NEW.company_id
       AND nota_fiscal_numero = v_number;
  END IF;

  RETURN NEW;
END;
$function$;

-- Correção retroativa: pedidos que ficaram presos em "NF Emitida" com uma nota
-- já cancelada (ex.: NF 658) voltam para "Pendentes" com a nota marcada como cancelada.
UPDATE public.sales s
   SET pipeline_stage = 'pendente',
       status = CASE
         WHEN lower(coalesce(s.status, '')) IN ('cancelada', 'cancelado') THEN 'concluida'
         ELSE s.status
       END,
       spedy_invoice_status = 'canceled'
  FROM public.fiscal_invoices fi
 WHERE fi.company_id = s.company_id
   AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
   AND fi.invoice_number IS NOT NULL
   AND btrim(fi.invoice_number) <> ''
   AND (s.spedy_invoice_number = btrim(fi.invoice_number) OR s.nota_fiscal_numero = btrim(fi.invoice_number));

UPDATE public.store_orders o
   SET status = 'pendente',
       pipeline_stage = 'pendente'
  FROM public.fiscal_invoices fi
 WHERE fi.company_id = o.company_id
   AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
   AND fi.invoice_number IS NOT NULL
   AND btrim(fi.invoice_number) <> ''
   AND o.nota_fiscal_numero = btrim(fi.invoice_number);

UPDATE public.lavajato_orders l
   SET status = 'aguardando'
  FROM public.fiscal_invoices fi
 WHERE fi.company_id = l.company_id
   AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
   AND fi.invoice_number IS NOT NULL
   AND btrim(fi.invoice_number) <> ''
   AND l.nota_fiscal_numero = btrim(fi.invoice_number);
