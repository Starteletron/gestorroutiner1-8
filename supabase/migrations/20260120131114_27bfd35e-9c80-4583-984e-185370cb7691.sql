-- Corrigir a subetapa VERIFICAR_NFE para usar o código correto BAIXAR_XML_NFE
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'BAIXAR_XML_NFE'
WHERE codigo = 'VERIFICAR_NFE';

-- Criar nova subetapa para "Baixar XML e Excel - NFe" que não existia
INSERT INTO fiscal_workflow_substages (
  stage_id,
  codigo,
  nome,
  descricao,
  ordem,
  requer_inscricao_estadual,
  requer_inscricao_municipal,
  tipo_atividade_requerido,
  requires_fiscal_step_code,
  ativo
)
SELECT 
  id as stage_id,
  'BAIXAR_XML_NFE' as codigo,
  'Baixar XML e Excel - NFe' as nome,
  'Baixar arquivos XML e Excel das notas fiscais eletrônicas' as descricao,
  4.5 as ordem,
  true as requer_inscricao_estadual,
  false as requer_inscricao_municipal,
  ARRAY['comercio', 'mista'] as tipo_atividade_requerido,
  'BAIXAR_XML_NFE' as requires_fiscal_step_code,
  true as ativo
FROM fiscal_workflow_stages
WHERE codigo = 'APURACAO'
ON CONFLICT DO NOTHING;

-- Criar nova subetapa para "Baixar XML e Excel - NFCe" 
INSERT INTO fiscal_workflow_substages (
  stage_id,
  codigo,
  nome,
  descricao,
  ordem,
  requer_inscricao_estadual,
  requer_inscricao_municipal,
  tipo_atividade_requerido,
  requires_fiscal_step_code,
  ativo
)
SELECT 
  id as stage_id,
  'BAIXAR_XML_NFCE' as codigo,
  'Baixar XML e Excel - NFCe' as nome,
  'Baixar arquivos XML e Excel das notas fiscais de consumidor' as descricao,
  4.6 as ordem,
  true as requer_inscricao_estadual,
  false as requer_inscricao_municipal,
  ARRAY['comercio', 'mista'] as tipo_atividade_requerido,
  'BAIXAR_XML_NFCE' as requires_fiscal_step_code,
  true as ativo
FROM fiscal_workflow_stages
WHERE codigo = 'APURACAO'
ON CONFLICT DO NOTHING;