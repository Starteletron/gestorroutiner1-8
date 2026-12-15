ALTER TABLE public.warehouse_orders
  ADD COLUMN IF NOT EXISTS quote_id uuid REFERENCES public.quotes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS quote_number text;

CREATE INDEX IF NOT EXISTS idx_warehouse_orders_quote_id ON public.warehouse_orders(quote_id);