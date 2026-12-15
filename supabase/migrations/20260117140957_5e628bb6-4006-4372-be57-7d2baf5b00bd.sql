-- Add obligation_id column to fiscal_workflow_executions
ALTER TABLE public.fiscal_workflow_executions
ADD COLUMN IF NOT EXISTS obligation_id UUID REFERENCES public.obligation_catalog(id);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_fiscal_workflow_executions_obligation_id 
ON public.fiscal_workflow_executions(obligation_id);

-- Make substage_id nullable since obligations won't have a substage
ALTER TABLE public.fiscal_workflow_executions
ALTER COLUMN substage_id DROP NOT NULL;