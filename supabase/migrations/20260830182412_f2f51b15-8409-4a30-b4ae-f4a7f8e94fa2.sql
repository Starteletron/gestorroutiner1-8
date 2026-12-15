ALTER TABLE public.fiscal_scenarios
  ADD COLUMN IF NOT EXISTS natureza_operacao text,
  ADD COLUMN IF NOT EXISTS finalidade text NOT NULL DEFAULT 'normal';