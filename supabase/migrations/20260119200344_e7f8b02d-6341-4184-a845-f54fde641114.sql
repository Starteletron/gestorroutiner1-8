-- Criar novos fiscal steps para substages que estão aparecendo sem configuração
INSERT INTO fiscal_routine_steps (codigo, nome, descricao, ordem, ativo) VALUES
('RELATORIO_VENDAS', 'Solicitar relatório de vendas', 'Solicitar relatório de vendas do cliente', 15, true),
('INFORMAR_OBRIGATORIEDADE_NF', 'Informar obrigatoriedade de NF', 'Informar cliente sobre obrigatoriedade de emissão de nota fiscal', 16, true),
('VERIFICAR_NFSE', 'Verificar NFS-e', 'Verificar notas fiscais de serviço emitidas', 17, true),
('RELATORIO_SERVICOS', 'Gerar relatório de serviços', 'Gerar relatório de serviços prestados', 18, true),
('RELATORIO_COMPRAS', 'Salvar relatório de compras', 'Salvar relatório de compras na pasta', 19, true),
('SEPARAR_RECEITAS', 'Separar receitas', 'Separar receitas por atividade/anexo', 20, true),
('GERAR_PGDAS', 'Gerar PGDAS-D', 'Gerar declaração PGDAS-D no portal', 21, true),
('GERAR_GUIA_DAS', 'Gerar guia DAS', 'Gerar guia de pagamento DAS', 22, true),
('SALVAR_GUIA_DAS', 'Salvar guia DAS', 'Salvar guia DAS na pasta', 23, true),
('EMITIR_CND', 'Emitir certidões negativas', 'Emitir CNDs federal, estadual e municipal', 24, true);

-- Vincular as substages aos novos fiscal steps
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'RELATORIO_VENDAS' WHERE codigo = 'SOLICITAR_RELATORIO_VENDAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'INFORMAR_OBRIGATORIEDADE_NF' WHERE codigo = 'INFORMAR_OBRIGATORIEDADE_NOTA';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'VERIFICAR_NFSE' WHERE codigo = 'VERIFICAR_NFSE';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'RELATORIO_SERVICOS' WHERE codigo = 'GERAR_RELATORIO_SERVICOS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'RELATORIO_COMPRAS' WHERE codigo = 'SALVAR_RELATORIO_COMPRAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'SEPARAR_RECEITAS' WHERE codigo = 'SEPARAR_RECEITAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'GERAR_PGDAS' WHERE codigo = 'GERAR_PGDAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'GERAR_GUIA_DAS' WHERE codigo = 'GERAR_GUIA_DAS';
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'SALVAR_GUIA_DAS' WHERE codigo = 'SALVAR_GUIA_DRIVE';

-- Vincular certidões ao step de CND
UPDATE fiscal_workflow_substages SET requires_fiscal_step_code = 'EMITIR_CND' WHERE codigo IN ('EMITIR_CND_FEDERAL', 'EMITIR_CND_ESTADUAL', 'EMITIR_CND_MUNICIPAL', 'SALVAR_CERTIDOES_DRIVE');