ALTER TABLE public.purchase_receiving
  ADD COLUMN IF NOT EXISTS estoque_confirmado boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS data_confirmacao_estoque timestamptz;

CREATE INDEX IF NOT EXISTS idx_purchase_receiving_pending_stock
  ON public.purchase_receiving (purchase_id)
  WHERE estoque_confirmado = false;