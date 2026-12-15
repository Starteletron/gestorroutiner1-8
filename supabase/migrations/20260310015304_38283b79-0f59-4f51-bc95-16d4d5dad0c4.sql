ALTER TABLE public.pdv_deliveries 
  ADD COLUMN IF NOT EXISTS despacho_cpf text,
  ADD COLUMN IF NOT EXISTS despacho_assinatura_url text;