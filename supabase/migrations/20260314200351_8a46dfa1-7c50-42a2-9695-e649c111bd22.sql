ALTER TABLE public.store_orders 
  ADD COLUMN IF NOT EXISTS preco_original numeric DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS desconto_valor numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS desconto_nome text DEFAULT NULL;