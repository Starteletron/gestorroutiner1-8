
-- ========================================
-- FIX: Add tenant isolation to fiscal_pendencies and dp_pendencies
-- ========================================

-- Drop the insecure policy for fiscal_pendencies
DROP POLICY IF EXISTS "Internal users can manage fiscal pendencies" ON public.fiscal_pendencies;

-- Create tenant-isolated policies for fiscal_pendencies
CREATE POLICY "Admins can manage tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR ALL
USING (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = fiscal_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
)
WITH CHECK (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = fiscal_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
);

CREATE POLICY "Internal users can view tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR SELECT
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can insert tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR INSERT
WITH CHECK (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can update tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR UPDATE
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "Internal users can delete tenant fiscal pendencies"
ON public.fiscal_pendencies
FOR DELETE
USING (
  is_internal_user(auth.uid())
  AND is_responsible_for_company(auth.uid(), company_id)
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = fiscal_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

-- ========================================
-- Fix dp_pendencies policies with tenant isolation
-- ========================================

-- Drop the insecure admin policy for dp_pendencies
DROP POLICY IF EXISTS "Admins podem gerenciar pendências DP" ON public.dp_pendencies;

-- Create tenant-isolated policies for dp_pendencies
CREATE POLICY "Admins can manage tenant dp pendencies"
ON public.dp_pendencies
FOR ALL
USING (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = dp_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
)
WITH CHECK (
  (is_super_admin(auth.uid()))
  OR (
    is_admin(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM companies c 
      WHERE c.id = dp_pendencies.company_id 
      AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
    )
  )
);

-- Also add insert/update/delete for DP responsibles
CREATE POLICY "DP responsibles can insert tenant dp pendencies"
ON public.dp_pendencies
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "DP responsibles can update tenant dp pendencies"
ON public.dp_pendencies
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

CREATE POLICY "DP responsibles can delete tenant dp pendencies"
ON public.dp_pendencies
FOR DELETE
USING (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

-- Also update the SELECT policy to include tenant check
DROP POLICY IF EXISTS "Responsáveis DP podem ver pendências de suas empresas" ON public.dp_pendencies;

CREATE POLICY "DP responsibles can view tenant dp pendencies"
ON public.dp_pendencies
FOR SELECT
USING (
  EXISTS (
    SELECT 1 
    FROM company_responsibles cr
    JOIN user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id 
    AND cr.user_id = auth.uid() 
    AND ud.departamento = 'dp'
  )
  AND EXISTS (
    SELECT 1 FROM companies c 
    WHERE c.id = dp_pendencies.company_id 
    AND c.tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);
