-- Add column to store the value of issued invoices for NFS-e verification
ALTER TABLE public.fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS valor_notas_emitidas NUMERIC(15,2) DEFAULT NULL;