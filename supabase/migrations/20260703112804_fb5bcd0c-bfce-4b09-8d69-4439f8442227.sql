
ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS cancel_justification TEXT,
  ADD COLUMN IF NOT EXISTS cancel_protocol TEXT,
  ADD COLUMN IF NOT EXISTS canceled_by UUID REFERENCES auth.users(id);
