ALTER TABLE public.store_orders
  ADD COLUMN IF NOT EXISTS source_company_id uuid,
  ADD COLUMN IF NOT EXISTS source_company_name text,
  ADD COLUMN IF NOT EXISTS qty_invoiced numeric NOT NULL DEFAULT 0;

ALTER TABLE public.sale_items
  ADD COLUMN IF NOT EXISTS source_company_id uuid,
  ADD COLUMN IF NOT EXISTS source_company_name text,
  ADD COLUMN IF NOT EXISTS qty_invoiced numeric NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.order_invoice_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  issuer_company_id uuid NOT NULL,
  issuer_company_name text,
  order_kind text NOT NULL CHECK (order_kind IN ('sale','store_order')),
  order_key text NOT NULL,
  item_id uuid NOT NULL,
  quantity numeric NOT NULL DEFAULT 0,
  amount numeric NOT NULL DEFAULT 0,
  fiscal_invoice_id uuid,
  invoice_number text,
  invoice_url text,
  invoice_status text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_invoice_allocations TO authenticated;
GRANT ALL ON public.order_invoice_allocations TO service_role;

ALTER TABLE public.order_invoice_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage allocations of their companies"
ON public.order_invoice_allocations
FOR ALL
TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_order_invoice_alloc_order ON public.order_invoice_allocations(order_kind, order_key);
CREATE INDEX IF NOT EXISTS idx_order_invoice_alloc_item ON public.order_invoice_allocations(item_id);
CREATE INDEX IF NOT EXISTS idx_order_invoice_alloc_company ON public.order_invoice_allocations(company_id);

CREATE OR REPLACE FUNCTION public.recalc_order_item_invoiced()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item uuid;
  v_kind text;
  v_total numeric;
BEGIN
  v_item := COALESCE(NEW.item_id, OLD.item_id);
  v_kind := COALESCE(NEW.order_kind, OLD.order_kind);

  SELECT COALESCE(SUM(quantity), 0) INTO v_total
  FROM public.order_invoice_allocations
  WHERE item_id = v_item;

  IF v_kind = 'sale' THEN
    UPDATE public.sale_items SET qty_invoiced = v_total WHERE id = v_item;
  ELSE
    UPDATE public.store_orders SET qty_invoiced = v_total WHERE id = v_item;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_order_item_invoiced ON public.order_invoice_allocations;
CREATE TRIGGER trg_recalc_order_item_invoiced
AFTER INSERT OR UPDATE OR DELETE ON public.order_invoice_allocations
FOR EACH ROW EXECUTE FUNCTION public.recalc_order_item_invoiced();

CREATE OR REPLACE FUNCTION public.set_order_invoice_allocations_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_invoice_allocations_updated_at ON public.order_invoice_allocations;
CREATE TRIGGER trg_order_invoice_allocations_updated_at
BEFORE UPDATE ON public.order_invoice_allocations
FOR EACH ROW EXECUTE FUNCTION public.set_order_invoice_allocations_updated_at();