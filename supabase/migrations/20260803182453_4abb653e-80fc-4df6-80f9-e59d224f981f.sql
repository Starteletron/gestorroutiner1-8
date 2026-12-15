ALTER TABLE public.pdv_customers
  ADD COLUMN IF NOT EXISTS tipo_pessoa text,
  ADD COLUMN IF NOT EXISTS inscricao_municipal text,
  ADD COLUMN IF NOT EXISTS suframa text,
  ADD COLUMN IF NOT EXISTS codigo_ibge text,
  ADD COLUMN IF NOT EXISTS regime_tributario text;