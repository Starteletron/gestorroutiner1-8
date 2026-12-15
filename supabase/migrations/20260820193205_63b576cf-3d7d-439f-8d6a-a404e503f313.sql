UPDATE public.standalone_serials 
SET source_branch_id = company_id 
WHERE source_branch_id IS NULL;