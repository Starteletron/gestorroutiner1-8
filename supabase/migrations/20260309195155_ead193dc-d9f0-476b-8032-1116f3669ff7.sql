ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS garantia_inicio DATE,
  ADD COLUMN IF NOT EXISTS garantia_prazo_meses INTEGER,
  ADD COLUMN IF NOT EXISTS garantia_fim DATE,
  ADD COLUMN IF NOT EXISTS garantia_origem TEXT DEFAULT 'entrega';