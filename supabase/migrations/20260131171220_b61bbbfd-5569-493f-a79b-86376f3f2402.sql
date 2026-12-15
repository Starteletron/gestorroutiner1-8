-- Drop the old constraint and create a new one with all valid values
ALTER TABLE public.tomadores DROP CONSTRAINT IF EXISTS chk_tipo_tributacao;

ALTER TABLE public.tomadores ADD CONSTRAINT chk_tipo_tributacao 
CHECK (
  (tipo_tributacao IS NULL) OR 
  (tipo_tributacao IN ('tributavel', 'tributavel_sn', 'isento', 'imune', 'nao_incidencia'))
);