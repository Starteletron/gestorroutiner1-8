
ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS forma_pagamento text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS numero_parcelas integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS valor_frete numeric(15,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS desconto numeric(15,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS data_recebimento date DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS observacao_financeira text DEFAULT NULL;
