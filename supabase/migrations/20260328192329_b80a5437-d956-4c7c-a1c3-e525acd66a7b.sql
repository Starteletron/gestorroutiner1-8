ALTER TABLE public.company_categorization_rules
  ADD COLUMN condicao_valor text NOT NULL DEFAULT 'qualquer',
  ADD COLUMN valor_min numeric DEFAULT NULL,
  ADD COLUMN valor_max numeric DEFAULT NULL;