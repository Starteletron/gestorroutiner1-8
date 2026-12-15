ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS bl_number TEXT,
  ADD COLUMN IF NOT EXISTS bl_date DATE,
  ADD COLUMN IF NOT EXISTS packing_list_number TEXT,
  ADD COLUMN IF NOT EXISTS packing_list_volumes TEXT,
  ADD COLUMN IF NOT EXISTS packing_list_peso_bruto TEXT;