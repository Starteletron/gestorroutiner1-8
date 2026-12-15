ALTER TABLE public.viability_analyses ADD COLUMN IF NOT EXISTS tax_regime text;
GRANT ALL ON public.viability_analyses TO authenticated;
GRANT ALL ON public.viability_analyses TO service_role;