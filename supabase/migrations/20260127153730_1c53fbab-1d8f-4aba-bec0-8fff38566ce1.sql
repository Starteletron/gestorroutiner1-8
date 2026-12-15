-- Add new optional fields to tomadores table
ALTER TABLE public.tomadores
ADD COLUMN IF NOT EXISTS cnae_servico VARCHAR(255),
ADD COLUMN IF NOT EXISTS sub_cnae_servico VARCHAR(255),
ADD COLUMN IF NOT EXISTS quantidade_servicos INTEGER,
ADD COLUMN IF NOT EXISTS tipo_tributacao VARCHAR(20),
ADD COLUMN IF NOT EXISTS tipo_recolhimento VARCHAR(20);

-- Add check constraints for the enum-like fields
ALTER TABLE public.tomadores
ADD CONSTRAINT chk_tipo_tributacao CHECK (tipo_tributacao IS NULL OR tipo_tributacao IN ('tributavel', 'isento')),
ADD CONSTRAINT chk_tipo_recolhimento CHECK (tipo_recolhimento IS NULL OR tipo_recolhimento IN ('proprio', 'retido'));

COMMENT ON COLUMN public.tomadores.cnae_servico IS 'CNAE do serviço prestado';
COMMENT ON COLUMN public.tomadores.sub_cnae_servico IS 'SubCNAE do serviço prestado';
COMMENT ON COLUMN public.tomadores.quantidade_servicos IS 'Quantidade de serviços';
COMMENT ON COLUMN public.tomadores.tipo_tributacao IS 'Tipo de tributação: tributavel ou isento';
COMMENT ON COLUMN public.tomadores.tipo_recolhimento IS 'Tipo de recolhimento: proprio ou retido';