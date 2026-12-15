-- Remove the requires_obligation_code restriction from these substages
-- They should appear based on fiscal routine config, not financial obligations
UPDATE fiscal_workflow_substages 
SET requires_obligation_code = NULL
WHERE codigo IN (
  'COBRAR_EXTRATO',
  'SALVAR_EXTRATO', 
  'CONFERIR_EXTRATO',
  'SALVAR_ARQUIVOS_COMPETENCIA',
  'INFORMAR_OBRIGATORIEDADE_NOTA'
);