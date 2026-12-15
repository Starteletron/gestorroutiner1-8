-- =============================================
-- FIX 1: company_monthly_balances - restrict to company financial access
-- =============================================
DROP POLICY IF EXISTS "Authenticated users can view monthly balances" ON public.company_monthly_balances;
DROP POLICY IF EXISTS "Authenticated users can insert monthly balances" ON public.company_monthly_balances;
DROP POLICY IF EXISTS "Authenticated users can update monthly balances" ON public.company_monthly_balances;

CREATE POLICY "Users with financial access can view monthly balances"
ON public.company_monthly_balances FOR SELECT
TO public
USING (public.can_access_company_financials(auth.uid(), company_id));

CREATE POLICY "Users with financial access can insert monthly balances"
ON public.company_monthly_balances FOR INSERT
TO public
WITH CHECK (public.can_access_company_financials(auth.uid(), company_id));

CREATE POLICY "Users with financial access can update monthly balances"
ON public.company_monthly_balances FOR UPDATE
TO public
USING (public.can_access_company_financials(auth.uid(), company_id));

-- =============================================
-- FIX 2: process_notes - restrict to internal users and company members
-- =============================================
DROP POLICY IF EXISTS "Users can view process notes" ON public.process_notes;
DROP POLICY IF EXISTS "Authenticated users can create process notes" ON public.process_notes;
DROP POLICY IF EXISTS "Authenticated users can update process notes" ON public.process_notes;
DROP POLICY IF EXISTS "Authenticated users can delete process notes" ON public.process_notes;

CREATE POLICY "Internal users and company members can view process notes"
ON public.process_notes FOR SELECT
TO public
USING (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

CREATE POLICY "Internal users can create process notes"
ON public.process_notes FOR INSERT
TO public
WITH CHECK (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

CREATE POLICY "Internal users can update process notes"
ON public.process_notes FOR UPDATE
TO public
USING (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

CREATE POLICY "Internal users can delete process notes"
ON public.process_notes FOR DELETE
TO public
USING (
  public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_processes cp
    JOIN public.company_members cm ON cm.company_id = cp.company_id AND cm.user_id = auth.uid() AND cm.status = 'ativo'
    WHERE cp.id = process_notes.process_id
  )
);

-- =============================================
-- FIX 3: Make company-documents bucket private
-- =============================================
UPDATE storage.buckets SET public = false WHERE id = 'company-documents';
