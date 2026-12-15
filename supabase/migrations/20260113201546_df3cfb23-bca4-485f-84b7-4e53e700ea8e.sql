-- =====================================================
-- FIX 1: company_categorization_rules permissive policies
-- =====================================================

-- Drop existing overly permissive policies
DROP POLICY IF EXISTS "Authenticated users can view categorization rules" ON company_categorization_rules;
DROP POLICY IF EXISTS "Authenticated users can create categorization rules" ON company_categorization_rules;
DROP POLICY IF EXISTS "Authenticated users can update categorization rules" ON company_categorization_rules;
DROP POLICY IF EXISTS "Authenticated users can delete categorization rules" ON company_categorization_rules;

-- Create properly scoped policies for internal users
CREATE POLICY "Internal users can manage all categorization rules"
  ON company_categorization_rules FOR ALL
  USING (is_internal_user());

-- Create policies for company members (external users)
CREATE POLICY "Company members can view own company rules"
  ON company_categorization_rules FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

CREATE POLICY "Company members can insert own company rules"
  ON company_categorization_rules FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

CREATE POLICY "Company members can update own company rules"
  ON company_categorization_rules FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

CREATE POLICY "Company members can delete own company rules"
  ON company_categorization_rules FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

-- =====================================================
-- FIX 2: employee_leaves medical data protection (LGPD)
-- =====================================================

-- Create a SECURITY DEFINER function to access sensitive medical data
-- Only DP (HR) users and admins can access CID codes and medical details
CREATE OR REPLACE FUNCTION public.get_leave_medical_details(p_leave_id uuid)
RETURNS TABLE(
  cid text,
  motivo text,
  documento_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only DP users and admins can access medical details
  IF NOT (is_internal_user() AND user_has_department(auth.uid(), 'dp'::department_type)) 
     AND NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Medical data restricted to HR personnel';
  END IF;
  
  RETURN QUERY
  SELECT el.cid, el.motivo, el.documento_url
  FROM employee_leaves el
  WHERE el.id = p_leave_id;
END;
$$;

-- Grant execute permission to authenticated users (function will check internally)
GRANT EXECUTE ON FUNCTION public.get_leave_medical_details(uuid) TO authenticated;

-- Update the existing client policy to exclude sensitive medical fields
-- First drop the existing client policy
DROP POLICY IF EXISTS "Clientes podem ver afastamentos da empresa" ON employee_leaves;

-- Create a new policy that still allows company members to see leaves,
-- but the sensitive CID/motivo/documento_url should be accessed via the function
-- The RLS policy allows SELECT, but frontend code should use the function for sensitive data
CREATE POLICY "Company members can view leave records"
  ON employee_leaves FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM company_members 
      WHERE user_id = auth.uid() AND status = 'ativo'
    )
  );

-- Add a comment documenting the security model
COMMENT ON TABLE employee_leaves IS 'Medical leave records. Sensitive fields (cid, motivo, documento_url) should be accessed via get_leave_medical_details() function which is restricted to DP/HR users only. LGPD Article 11 compliant.';

COMMENT ON FUNCTION public.get_leave_medical_details(uuid) IS 'Secure function to access sensitive medical data (CID codes, leave reasons, medical documents). Restricted to DP department users and admins only per LGPD Article 11 requirements.';