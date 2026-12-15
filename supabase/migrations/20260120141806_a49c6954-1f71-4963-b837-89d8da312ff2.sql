-- Add columns for NFe/NFCe values in fiscal workflow executions
ALTER TABLE public.fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS valor_entradas NUMERIC,
ADD COLUMN IF NOT EXISTS valor_saidas NUMERIC;