-- Add a field to link substages to fiscal routine steps
ALTER TABLE fiscal_workflow_substages 
ADD COLUMN IF NOT EXISTS requires_fiscal_step_code TEXT;

-- Map substages to their corresponding fiscal routine step codes
-- COBRAR_EXTRATO, SALVAR_EXTRATO, CONFERIR_EXTRATO -> SOLICITAR_EXTRATO
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'SOLICITAR_EXTRATO'
WHERE codigo IN ('COBRAR_EXTRATO', 'SALVAR_EXTRATO', 'CONFERIR_EXTRATO');

-- VERIFICAR_NFE, SOLICITAR_RELATORIO_VENDAS related to XML NFe
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'BAIXAR_XML_NFE'
WHERE codigo IN ('VERIFICAR_NFE', 'SALVAR_ARQUIVOS_COMPETENCIA');

-- VERIFICAR_NFCE related to NFCe
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'BAIXAR_XML_NFCE'
WHERE codigo = 'VERIFICAR_NFCE';

-- Verificar compras estado related to VERIFICAR_COMPRAS_FORA
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'VERIFICAR_COMPRAS_FORA'
WHERE codigo = 'VERIFICAR_COMPRAS_ESTADO';

-- INFORMAR_OBRIGATORIEDADE_NOTA doesn't need a specific step - should always appear
-- Leave it NULL so it appears for all companies

COMMENT ON COLUMN fiscal_workflow_substages.requires_fiscal_step_code IS 'Code of the fiscal routine step that must be enabled for this substage to appear';