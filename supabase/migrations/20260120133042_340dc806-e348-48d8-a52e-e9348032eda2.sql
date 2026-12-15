-- Adicionar colunas para protocolo e chave da declaração (útil para DIEF e outras declarações)
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN IF NOT EXISTS declaracao_protocolo text,
ADD COLUMN IF NOT EXISTS declaracao_chave text;

-- Comentários para documentação
COMMENT ON COLUMN public.fiscal_workflow_executions.declaracao_protocolo IS 'Protocolo da declaração (ex: DIEF)';
COMMENT ON COLUMN public.fiscal_workflow_executions.declaracao_chave IS 'Chave de acesso da declaração';