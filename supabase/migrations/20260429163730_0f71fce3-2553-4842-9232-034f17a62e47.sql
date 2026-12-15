-- Add columns for source tracking to warehouse_expeditions
ALTER TABLE public.warehouse_expeditions 
ADD COLUMN IF NOT EXISTS source_scope TEXT DEFAULT 'matriz',
ADD COLUMN IF NOT EXISTS source_branch_id UUID REFERENCES public.companies(id);

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_warehouse_expeditions_source_branch ON public.warehouse_expeditions(source_branch_id);