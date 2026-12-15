-- Adicionar campo para valor da nota fixa na tabela de execuções
ALTER TABLE fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS valor_nota_fixa numeric DEFAULT NULL;

-- Comentário explicativo
COMMENT ON COLUMN fiscal_workflow_executions.valor_nota_fixa IS 'Valor da nota fiscal fixa emitida na rotina fiscal';