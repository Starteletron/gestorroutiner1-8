-- Add column to store the billing amount identified in the bank statement
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN faturamento_extrato NUMERIC DEFAULT NULL;