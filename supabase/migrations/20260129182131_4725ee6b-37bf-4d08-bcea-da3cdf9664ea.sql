-- Add a new fiscal routine step code for bank statement tasks
-- This will allow us to control whether these substages appear in fiscal workflow

-- Update the bank statement related substages to require a specific fiscal step code
-- This will effectively hide them from the fiscal workflow unless explicitly enabled
UPDATE fiscal_workflow_substages 
SET requires_fiscal_step_code = 'EXTRATO_BANCARIO_FISCAL'
WHERE codigo IN ('COBRAR_EXTRATO', 'SALVAR_EXTRATO', 'CONFERIR_EXTRATO');

-- Add comment explaining this change
COMMENT ON TABLE fiscal_workflow_substages IS 'Substages with requires_fiscal_step_code = EXTRATO_BANCARIO_FISCAL are now handled by the Financial sector';