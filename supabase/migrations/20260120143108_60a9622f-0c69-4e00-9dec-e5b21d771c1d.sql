-- Add column to track if there were purchases from outside the state
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN houve_compra_fora_estado BOOLEAN DEFAULT NULL;