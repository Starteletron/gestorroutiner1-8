-- Adicionar campos de regras de tributação à tabela tomadores

-- 1. Dados do Prestador de Serviço
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS prestador_simples_nacional boolean DEFAULT NULL,
ADD COLUMN IF NOT EXISTS prestador_regime_tributario varchar(50) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.prestador_simples_nacional IS 'Empresa prestadora é optante do Simples Nacional?';
COMMENT ON COLUMN public.tomadores.prestador_regime_tributario IS 'Regime tributário: simples_nacional, lucro_presumido, lucro_real';

-- 2. Dados do Tomador - Localização
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS tomador_localizado varchar(20) DEFAULT 'brasil',
ADD COLUMN IF NOT EXISTS local_prestacao_pais varchar(100) DEFAULT 'Brasil',
ADD COLUMN IF NOT EXISTS local_prestacao_municipio varchar(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS local_prestacao_uf varchar(2) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.tomador_localizado IS 'brasil ou exterior';
COMMENT ON COLUMN public.tomadores.local_prestacao_pais IS 'País onde o serviço é prestado';
COMMENT ON COLUMN public.tomadores.local_prestacao_municipio IS 'Município do local de prestação (obrigatório se Brasil)';
COMMENT ON COLUMN public.tomadores.local_prestacao_uf IS 'UF do local de prestação (obrigatório se Brasil)';

-- 3. Redução de Base de Cálculo
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS possui_reducao_base boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS reducao_tipo varchar(20) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS reducao_valor numeric(15,4) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.possui_reducao_base IS 'Há redução de base do serviço?';
COMMENT ON COLUMN public.tomadores.reducao_tipo IS 'percentual ou valor_monetario';
COMMENT ON COLUMN public.tomadores.reducao_valor IS 'Valor ou percentual da redução';

-- 4. Tributação Federal (PIS/COFINS/CSLL)
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS tributacao_federal_codigo varchar(2) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS retencao_pis_cofins_csll varchar(20) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS aliquota_pis numeric(6,4) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS aliquota_cofins numeric(6,4) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS aliquota_csll numeric(6,4) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.tributacao_federal_codigo IS 'Código de tributação federal: 00, 01, 02, 03, 04, 08, 09';
COMMENT ON COLUMN public.tomadores.retencao_pis_cofins_csll IS 'retido ou nao_retido';
COMMENT ON COLUMN public.tomadores.aliquota_pis IS 'Alíquota PIS em % (até 4 casas decimais)';
COMMENT ON COLUMN public.tomadores.aliquota_cofins IS 'Alíquota COFINS em % (até 4 casas decimais)';
COMMENT ON COLUMN public.tomadores.aliquota_csll IS 'Alíquota CSLL em % (até 4 casas decimais)';

-- 5. ISSQN
ALTER TABLE public.tomadores 
ADD COLUMN IF NOT EXISTS issqn_suspenso boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS issqn_retido_tomador boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS issqn_beneficio_municipal boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS aliquota_iss numeric(6,4) DEFAULT NULL;

COMMENT ON COLUMN public.tomadores.issqn_suspenso IS 'A exigibilidade do recolhimento do ISSQN está suspensa?';
COMMENT ON COLUMN public.tomadores.issqn_retido_tomador IS 'Há retenção do ISSQN pelo tomador ou intermediário?';
COMMENT ON COLUMN public.tomadores.issqn_beneficio_municipal IS 'O serviço está amparado por benefício municipal?';
COMMENT ON COLUMN public.tomadores.aliquota_iss IS 'Alíquota ISS em %';