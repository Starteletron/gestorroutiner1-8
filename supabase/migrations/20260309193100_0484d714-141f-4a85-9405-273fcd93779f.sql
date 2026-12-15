
-- Add delivery confirmation fields to pdv_deliveries
ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS entrega_recebedor_nome TEXT,
  ADD COLUMN IF NOT EXISTS entrega_recebedor_cpf TEXT,
  ADD COLUMN IF NOT EXISTS entrega_quantidade INTEGER,
  ADD COLUMN IF NOT EXISTS entrega_foto_url TEXT,
  ADD COLUMN IF NOT EXISTS entrega_assinatura_url TEXT,
  ADD COLUMN IF NOT EXISTS entrega_observacao TEXT,
  ADD COLUMN IF NOT EXISTS entrega_data_hora TIMESTAMPTZ;
