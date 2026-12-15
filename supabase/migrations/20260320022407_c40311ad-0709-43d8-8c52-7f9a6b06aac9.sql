-- Add pickup/withdrawal order fields to pdv_deliveries
ALTER TABLE public.pdv_deliveries
  ADD COLUMN IF NOT EXISTS retirada_recebedor_nome TEXT,
  ADD COLUMN IF NOT EXISTS retirada_placa_veiculo TEXT,
  ADD COLUMN IF NOT EXISTS retirada_cor_veiculo TEXT,
  ADD COLUMN IF NOT EXISTS retirada_modelo_veiculo TEXT,
  ADD COLUMN IF NOT EXISTS retirada_responsavel_venda TEXT,
  ADD COLUMN IF NOT EXISTS retirada_ordem_criada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retirada_ordem_criada_por UUID;