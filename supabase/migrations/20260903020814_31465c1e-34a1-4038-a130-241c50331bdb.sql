ALTER TABLE public.lavajato_orders
  ADD COLUMN IF NOT EXISTS comprovante_url text,
  ADD COLUMN IF NOT EXISTS comprovante_path text,
  ADD COLUMN IF NOT EXISTS comprovante_status text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS fiado_vencimento date,
  ADD COLUMN IF NOT EXISTS forma_pagamento_codigo text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lavajato_orders_comprovante_status_check'
  ) THEN
    ALTER TABLE public.lavajato_orders
      ADD CONSTRAINT lavajato_orders_comprovante_status_check
      CHECK (comprovante_status IN ('pendente','anexado','nao_aplicavel'));
  END IF;
END $$;