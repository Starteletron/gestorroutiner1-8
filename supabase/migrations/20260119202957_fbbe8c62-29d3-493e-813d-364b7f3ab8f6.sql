-- Criar steps individuais para cada certidão
INSERT INTO public.fiscal_routine_steps (codigo, nome, descricao, ordem, ativo)
VALUES
  ('EMITIR_CND_FEDERAL', 'Emitir CND Federal', 'Emitir Certidão Negativa de Débitos Federal', 10, true),
  ('EMITIR_CND_ESTADUAL', 'Emitir CND Estadual', 'Emitir Certidão Negativa de Débitos Estadual', 11, true),
  ('EMITIR_CND_ESTADUAL_DIVIDA_ATIVA', 'Emitir CND Estadual Dívida Ativa', 'Emitir Certidão Negativa da Dívida Ativa Estadual', 12, true),
  ('EMITIR_CND_MUNICIPAL', 'Emitir CND Municipal', 'Emitir Certidão Negativa de Débitos Municipal', 13, true),
  ('EMITIR_CND_TST', 'Emitir CNDT (TST)', 'Emitir Certidão Negativa de Débitos Trabalhistas', 14, true),
  ('EMITIR_CRF_FGTS', 'Emitir CRF FGTS (Caixa)', 'Emitir Certificado de Regularidade do FGTS', 15, true),
  ('SALVAR_CERTIDOES', 'Salvar certidões na pasta', 'Salvar certidões na pasta da empresa', 16, true)
ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, descricao = EXCLUDED.descricao;

-- Adicionar novas substages de certidões
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo, requires_fiscal_step_code)
SELECT 
  '49cd9f40-7cdd-4a81-bd04-976448f3d00a',
  'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA',
  'Emitir CND Estadual Dívida Ativa',
  'Emitir Certidão Negativa da Dívida Ativa Estadual',
  2.5,
  true,
  'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA'
WHERE NOT EXISTS (SELECT 1 FROM public.fiscal_workflow_substages WHERE codigo = 'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA');

INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo, requires_fiscal_step_code, requer_inscricao_estadual)
SELECT 
  '49cd9f40-7cdd-4a81-bd04-976448f3d00a',
  'EMITIR_CND_TST',
  'Emitir CNDT (TST)',
  'Emitir Certidão Negativa de Débitos Trabalhistas',
  3.5,
  true,
  'EMITIR_CND_TST',
  false
WHERE NOT EXISTS (SELECT 1 FROM public.fiscal_workflow_substages WHERE codigo = 'EMITIR_CND_TST');

INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo, requires_fiscal_step_code, requer_inscricao_estadual)
SELECT 
  '49cd9f40-7cdd-4a81-bd04-976448f3d00a',
  'EMITIR_CRF_FGTS',
  'Emitir CRF FGTS (Caixa)',
  'Emitir Certificado de Regularidade do FGTS',
  3.6,
  true,
  'EMITIR_CRF_FGTS',
  false
WHERE NOT EXISTS (SELECT 1 FROM public.fiscal_workflow_substages WHERE codigo = 'EMITIR_CRF_FGTS');

-- Atualizar substages existentes para usar steps individuais
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND_FEDERAL' WHERE codigo = 'EMITIR_CND_FEDERAL';
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND_ESTADUAL' WHERE codigo = 'EMITIR_CND_ESTADUAL';
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND_MUNICIPAL' WHERE codigo = 'EMITIR_CND_MUNICIPAL';
UPDATE public.fiscal_workflow_substages SET requires_fiscal_step_code = 'SALVAR_CERTIDOES' WHERE codigo = 'SALVAR_CERTIDOES_DRIVE';

-- Reordenar para ficar na sequência correta
UPDATE public.fiscal_workflow_substages SET ordem = 1 WHERE codigo = 'EMITIR_CND_FEDERAL';
UPDATE public.fiscal_workflow_substages SET ordem = 2 WHERE codigo = 'EMITIR_CND_ESTADUAL';
UPDATE public.fiscal_workflow_substages SET ordem = 3 WHERE codigo = 'EMITIR_CND_ESTADUAL_DIVIDA_ATIVA';
UPDATE public.fiscal_workflow_substages SET ordem = 4 WHERE codigo = 'EMITIR_CND_MUNICIPAL';
UPDATE public.fiscal_workflow_substages SET ordem = 5 WHERE codigo = 'EMITIR_CND_TST';
UPDATE public.fiscal_workflow_substages SET ordem = 6 WHERE codigo = 'EMITIR_CRF_FGTS';
UPDATE public.fiscal_workflow_substages SET ordem = 7 WHERE codigo = 'SALVAR_CERTIDOES_DRIVE';