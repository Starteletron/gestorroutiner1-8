ALTER TABLE public.company_responsibles
ADD COLUMN IF NOT EXISTS percentual_ganho NUMERIC(5,2)
CHECK (percentual_ganho IS NULL OR (percentual_ganho >= 0 AND percentual_ganho <= 100));