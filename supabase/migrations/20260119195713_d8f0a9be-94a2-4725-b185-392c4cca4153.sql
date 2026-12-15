-- Add desobrigada column to fiscal_workflow_executions for marking obligations as not applicable
ALTER TABLE public.fiscal_workflow_executions 
ADD COLUMN IF NOT EXISTS desobrigada boolean DEFAULT false;