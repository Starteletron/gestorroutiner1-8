-- Corrige a classificação de notas fiscais canceladas no Kanban de emissão fiscal.
-- 1) Sincroniza o status do pedido/venda quando a nota é cancelada (trigger).
-- 2) Corrige os registros já existentes cujo cancelamento está confirmado em fiscal_invoices.

-- ---------------------------------------------------------------------------
-- 1) Trigger: fiscal_invoices.status -> cancelado propaga para a origem
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_canceled_invoice_to_origin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_canceled boolean;
BEGIN
  v_canceled := lower(coalesce(NEW.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado');

  IF NOT v_canceled THEN
    RETURN NEW;
  END IF;

  IF NEW.origin_id IS NOT NULL THEN
    -- Venda (PDV / balcão / Lava-Jato)
    UPDATE public.sales
       SET status = 'cancelada',
           pipeline_stage = 'cancelado',
           spedy_invoice_status = 'canceled'
     WHERE id = NEW.origin_id
       AND (
         coalesce(status, '') <> 'cancelada'
         OR coalesce(pipeline_stage, '') <> 'cancelado'
         OR coalesce(spedy_invoice_status, '') <> 'canceled'
       );

    -- Ordem do Lava-Jato
    UPDATE public.lavajato_orders
       SET status = 'cancelada',
           updated_at = now()
     WHERE id = NEW.origin_id
       AND coalesce(status, '') NOT IN ('cancelada', 'cancelado');

    -- Pedido do site
    UPDATE public.store_orders
       SET status = 'cancelado',
           updated_at = now()
     WHERE id = NEW.origin_id
       AND coalesce(status, '') NOT IN ('cancelado', 'cancelada');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_canceled_invoice_to_origin ON public.fiscal_invoices;
CREATE TRIGGER trg_sync_canceled_invoice_to_origin
AFTER INSERT OR UPDATE OF status ON public.fiscal_invoices
FOR EACH ROW
EXECUTE FUNCTION public.sync_canceled_invoice_to_origin();

-- ---------------------------------------------------------------------------
-- 2) Auditoria / correção dos registros existentes
--    Somente notas com cancelamento confirmado em fiscal_invoices.
-- ---------------------------------------------------------------------------

-- 2.1 Vendas cuja nota está cancelada mas a venda continua como emitida/concluída
UPDATE public.sales s
   SET status = 'cancelada',
       pipeline_stage = 'cancelado',
       spedy_invoice_status = 'canceled'
 WHERE EXISTS (
         SELECT 1
           FROM public.fiscal_invoices fi
          WHERE fi.origin_id = s.id
            AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
       )
   AND (
         coalesce(s.status, '') <> 'cancelada'
         OR coalesce(s.pipeline_stage, '') <> 'cancelado'
         OR coalesce(s.spedy_invoice_status, '') <> 'canceled'
       );

-- 2.2 Vendas cujo status da Spedy já é cancelado mas o status comercial ficou "concluida"
UPDATE public.sales s
   SET status = 'cancelada',
       pipeline_stage = 'cancelado'
 WHERE lower(coalesce(s.spedy_invoice_status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
   AND coalesce(s.status, '') <> 'cancelada';

-- 2.3 Ordens do Lava-Jato com nota cancelada
UPDATE public.lavajato_orders l
   SET status = 'cancelada',
       updated_at = now()
 WHERE EXISTS (
         SELECT 1
           FROM public.fiscal_invoices fi
          WHERE fi.origin_id = l.id
            AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
       )
   AND coalesce(l.status, '') NOT IN ('cancelada', 'cancelado');

-- 2.4 Pedidos do site com nota cancelada
UPDATE public.store_orders o
   SET status = 'cancelado',
       updated_at = now()
 WHERE EXISTS (
         SELECT 1
           FROM public.fiscal_invoices fi
          WHERE fi.origin_id = o.id
            AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
       )
   AND coalesce(o.status, '') NOT IN ('cancelado', 'cancelada');

-- 2.5 Notas canceladas sem origin_id: vincula pela venda que tem o mesmo número de nota
UPDATE public.fiscal_invoices fi
   SET origin_id = s.id,
       origin_type = coalesce(fi.origin_type, 'venda')
  FROM public.sales s
 WHERE fi.origin_id IS NULL
   AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
   AND fi.invoice_number IS NOT NULL
   AND s.company_id = fi.company_id
   AND s.spedy_invoice_number = fi.invoice_number
   AND coalesce(s.status, '') <> 'cancelada';

-- 2.6 Reaplica a propagação para as notas recém-vinculadas
UPDATE public.sales s
   SET status = 'cancelada',
       pipeline_stage = 'cancelado',
       spedy_invoice_status = 'canceled'
 WHERE EXISTS (
         SELECT 1
           FROM public.fiscal_invoices fi
          WHERE fi.origin_id = s.id
            AND lower(coalesce(fi.status, '')) IN ('canceled', 'cancelled', 'cancelada', 'cancelado')
       )
   AND (
         coalesce(s.status, '') <> 'cancelada'
         OR coalesce(s.pipeline_stage, '') <> 'cancelado'
         OR coalesce(s.spedy_invoice_status, '') <> 'canceled'
       );
