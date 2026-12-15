-- Add columns to track purchase breakdown in fiscal workflow executions
ALTER TABLE fiscal_workflow_executions
ADD COLUMN IF NOT EXISTS valor_imobilizado numeric,
ADD COLUMN IF NOT EXISTS valor_comercializacao numeric,
ADD COLUMN IF NOT EXISTS descricao_compras text;

-- Add comment for documentation
COMMENT ON COLUMN fiscal_workflow_executions.valor_imobilizado IS 'Valor das compras destinadas a imobilizado/ativo fixo';
COMMENT ON COLUMN fiscal_workflow_executions.valor_comercializacao IS 'Valor das compras destinadas a comercialização/revenda';
COMMENT ON COLUMN fiscal_workflow_executions.descricao_compras IS 'Descrição do que foi comprado';