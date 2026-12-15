-- =====================================================
-- SECURITY FIX: Employee Medical Leave Data Privacy
-- =====================================================

-- Issue: The employee_leaves table contains sensitive medical information 
-- (CID codes, medical diagnosis, leave reasons, medical certificates)
-- that is currently accessible to ALL company members.
-- This violates LGPD privacy requirements.

-- Solution: Restrict access to HR roles only (admin, DP department, cliente_admin, cliente_rh)
-- and allow employees to view their own leave records.

-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Company members can view leave records" ON public.employee_leaves;

-- Create restrictive policies for employee_leaves

-- Employees can view their own leave records (via user_id on employees table)
CREATE POLICY "employees_view_own_leaves"
ON public.employee_leaves FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = employee_leaves.employee_id
    AND e.user_id = auth.uid()
  )
);

-- HR personnel can view all leave records for companies they have access to
-- Uses the existing can_access_employee_pii function which checks:
-- - Admin status
-- - Internal user with DP department
-- - Company member with cliente_admin or cliente_rh role
CREATE POLICY "hr_view_leave_records"
ON public.employee_leaves FOR SELECT
USING (
  can_access_employee_pii(auth.uid(), company_id)
);

-- Note: The "Admins e DP podem gerenciar afastamentos" policy already handles 
-- INSERT/UPDATE/DELETE for admins and DP department users.
-- The "Admins podem ver afastamentos" and "DP pode ver afastamentos" policies
-- already exist for internal staff.

-- Add comment explaining the security model
COMMENT ON TABLE public.employee_leaves IS 'Employee leave records with LGPD-compliant access controls. Medical data (CID codes, motivo, atestado) is restricted to HR personnel only. Employees can view their own records.';