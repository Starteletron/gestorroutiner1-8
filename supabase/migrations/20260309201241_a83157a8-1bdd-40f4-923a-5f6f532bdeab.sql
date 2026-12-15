ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS despacho_produto_nome TEXT,
  ADD COLUMN IF NOT EXISTS despacho_quantidade INTEGER,
  ADD COLUMN IF NOT EXISTS despacho_data_hora TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS despacho_foto_url TEXT,
  ADD COLUMN IF NOT EXISTS despacho_observacao TEXT;