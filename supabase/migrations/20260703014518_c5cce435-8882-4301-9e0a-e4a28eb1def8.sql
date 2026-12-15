ALTER TABLE public.pdv_customers
  ADD COLUMN IF NOT EXISTS inscricao_estadual TEXT,
  ADD COLUMN IF NOT EXISTS indicador_ie TEXT NOT NULL DEFAULT '9';
COMMENT ON COLUMN public.pdv_customers.indicador_ie IS '1=Contribuinte ICMS, 2=Isento, 9=Não contribuinte';