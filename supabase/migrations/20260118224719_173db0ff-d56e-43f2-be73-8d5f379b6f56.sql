-- =====================================================
-- SECURITY FIX: Profiles and Employees PII Exposure
-- =====================================================

-- Issue 1: Profiles table email exposure
-- The profiles_select_restricted policy allows internal users to see all profiles (including emails)
-- Solution: Create a new secure policy that only allows viewing own profile for external users
-- and relies on profiles_safe view for any listings

-- First, drop the overly permissive policy
DROP POLICY IF EXISTS "profiles_select_restricted" ON public.profiles;

-- Create new restrictive SELECT policies for profiles
-- Users can only view their own profile
CREATE POLICY "profiles_view_own"
ON public.profiles FOR SELECT
USING (id = auth.uid());

-- Admins can view all profiles (needed for user management)
CREATE POLICY "profiles_admin_view_all"
ON public.profiles FOR SELECT
USING (is_admin(auth.uid()));

-- Internal users should use profiles_safe view for listings, but can view profiles of companies they manage
CREATE POLICY "profiles_internal_responsible"
ON public.profiles FOR SELECT
USING (
  is_internal_user(auth.uid()) 
  AND (
    -- Can see profiles of users from companies they are responsible for
    company_id IN (
      SELECT cr.company_id FROM company_responsibles cr WHERE cr.user_id = auth.uid()
    )
    OR
    -- Or internal users (colleagues)
    user_type = 'internal'
  )
);

-- Issue 2: Employees table PII exposure
-- Multiple policies allow company members to see ALL employee records
-- Solution: Restrict company member access to only see basic info via employees_safe view
-- Full PII access should be through can_access_employee_pii function only

-- Drop the overly permissive company member SELECT policy
DROP POLICY IF EXISTS "Clientes podem ver colaboradores da própria empresa" ON public.employees;

-- Drop the overly permissive view own policy that includes company member check
DROP POLICY IF EXISTS "Collaborators can view their own employee record" ON public.employees;

-- Create new restrictive policies for employees

-- Employees can only view their own full record
CREATE POLICY "employees_view_own_record"
ON public.employees FOR SELECT
USING (user_id = auth.uid());

-- HR/Admin client roles can view employees via can_access_employee_pii
-- (employees_hr_access policy already exists and uses can_access_employee_pii)

-- Company members with cliente_admin or cliente_rh role can access employee PII
-- This replaces the blanket access with role-based access
CREATE POLICY "employees_cliente_hr_access"
ON public.employees FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM company_members cm 
    WHERE cm.company_id = employees.company_id 
    AND cm.user_id = auth.uid() 
    AND cm.status = 'ativo'
    AND cm.role_cliente IN ('cliente_admin', 'cliente_rh')
  )
);

-- For other company members, they should use the employees_safe view
-- which excludes sensitive PII fields

-- Create or replace the employees_safe view to ensure it masks sensitive fields
DROP VIEW IF EXISTS public.employees_safe;

CREATE VIEW public.employees_safe
WITH (security_invoker=on) AS
SELECT 
  id,
  company_id,
  user_id,
  nome,
  tipo_colaborador,
  tipo_contrato,
  status,
  cargo,
  departamento,
  data_admissao,
  data_demissao,
  created_at,
  updated_at
  -- Excluded: cpf, rg, telefone, email, endereco fields, bank fields, salary fields
FROM public.employees;

-- Grant access to the safe view
GRANT SELECT ON public.employees_safe TO authenticated;

-- Add comment explaining the security model
COMMENT ON VIEW public.employees_safe IS 'Safe view of employees excluding PII. Use this for listings. Full access requires can_access_employee_pii permission (admin, DP department, or cliente_admin/cliente_rh roles).';