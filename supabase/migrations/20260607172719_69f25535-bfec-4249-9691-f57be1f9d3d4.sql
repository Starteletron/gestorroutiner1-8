
-- Drop the standalone internal_demands table - we now use shared company_demands
DROP TABLE IF EXISTS public.internal_demands CASCADE;

-- Add column to allow assigning a demand to an internal (office) user
ALTER TABLE public.company_demands
  ADD COLUMN IF NOT EXISTS responsavel_internal_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS departamento public.department_type;

CREATE INDEX IF NOT EXISTS idx_company_demands_responsavel_internal
  ON public.company_demands(responsavel_internal_id);

-- Allow the assigned internal user to view/update their demand
DROP POLICY IF EXISTS "Internal responsible can view demand" ON public.company_demands;
CREATE POLICY "Internal responsible can view demand"
ON public.company_demands
FOR SELECT
TO authenticated
USING (responsavel_internal_id = auth.uid());

DROP POLICY IF EXISTS "Internal responsible can update demand status" ON public.company_demands;
CREATE POLICY "Internal responsible can update demand status"
ON public.company_demands
FOR UPDATE
TO authenticated
USING (responsavel_internal_id = auth.uid())
WITH CHECK (responsavel_internal_id = auth.uid());
