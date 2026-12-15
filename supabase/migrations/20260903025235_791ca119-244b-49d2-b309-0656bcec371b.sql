-- 1) Campos de recebimento nas vendas
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS amount_paid numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pago';

-- 2) Baixas de recebimento
CREATE TABLE IF NOT EXISTS public.sale_receivable_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  valor numeric NOT NULL,
  data_pagamento date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  forma_pagamento text,
  comprovante_url text,
  comprovante_path text,
  observacao text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_receivable_payments TO authenticated;
GRANT ALL ON public.sale_receivable_payments TO service_role;

ALTER TABLE public.sale_receivable_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company members manage sale receivable payments" ON public.sale_receivable_payments;
CREATE POLICY "Company members manage sale receivable payments"
ON public.sale_receivable_payments FOR ALL TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_sale_receivable_payments_sale ON public.sale_receivable_payments(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_receivable_payments_company ON public.sale_receivable_payments(company_id);
CREATE INDEX IF NOT EXISTS idx_sales_payment_status ON public.sales(company_id, payment_status);

DROP TRIGGER IF EXISTS trg_sale_receivable_payments_updated_at ON public.sale_receivable_payments;
CREATE TRIGGER trg_sale_receivable_payments_updated_at
BEFORE UPDATE ON public.sale_receivable_payments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Recalcula o recebido e a situação da venda
CREATE OR REPLACE FUNCTION public.recalc_sale_payment_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale uuid := COALESCE(NEW.sale_id, OLD.sale_id);
  v_total numeric;
  v_paid numeric;
BEGIN
  SELECT COALESCE(total, 0) INTO v_total FROM public.sales WHERE id = v_sale;
  SELECT COALESCE(SUM(valor), 0) INTO v_paid FROM public.sale_receivable_payments WHERE sale_id = v_sale;

  UPDATE public.sales
     SET amount_paid = v_paid,
         payment_status = CASE
           WHEN v_paid >= v_total - 0.009 THEN 'pago'
           WHEN v_paid > 0 THEN 'parcial'
           ELSE 'pendente'
         END
   WHERE id = v_sale;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_sale_payment_status ON public.sale_receivable_payments;
CREATE TRIGGER trg_recalc_sale_payment_status
AFTER INSERT OR UPDATE OR DELETE ON public.sale_receivable_payments
FOR EACH ROW EXECUTE FUNCTION public.recalc_sale_payment_status();

-- 4) Lava-Jato: valor recebido e situação do pagamento
ALTER TABLE public.lavajato_orders
  ADD COLUMN IF NOT EXISTS valor_pago numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pagamento_status text;

-- 5) Backfill: vendas à vista continuam pagas; fiado passa a pendente
UPDATE public.sales s
   SET payment_status = 'pago',
       amount_paid = COALESCE(s.total, 0)
 WHERE COALESCE(s.payment_method, '') <> 'fiado'
   AND s.payment_status = 'pago'
   AND COALESCE(s.amount_paid, 0) = 0;

UPDATE public.sales s
   SET payment_status = 'pendente',
       amount_paid = 0
 WHERE s.payment_method = 'fiado'
   AND NOT EXISTS (SELECT 1 FROM public.sale_receivable_payments p WHERE p.sale_id = s.id);

UPDATE public.sales s
   SET due_date = COALESCE(s.due_date, o.fiado_vencimento)
  FROM public.lavajato_orders o
 WHERE o.sale_id = s.id AND o.fiado_vencimento IS NOT NULL;

UPDATE public.lavajato_orders o
   SET pago = false,
       valor_pago = 0,
       pagamento_status = 'pendente'
  FROM public.sales s
 WHERE o.sale_id = s.id
   AND s.payment_method = 'fiado'
   AND s.payment_status = 'pendente';

UPDATE public.lavajato_orders o
   SET pagamento_status = 'pago',
       valor_pago = COALESCE(s.total, 0)
  FROM public.sales s
 WHERE o.sale_id = s.id
   AND s.payment_status = 'pago'
   AND o.pagamento_status IS NULL;