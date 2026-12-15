
-- =============================================
-- 1. Add tenant_id to certificate and accounting tables
-- =============================================
ALTER TABLE public.certificate_stock ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.certificate_sales ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.certificate_stock_movements ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.accounting_expenses ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.accounting_income ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);
ALTER TABLE public.accounting_receivables ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

-- =============================================
-- 2. Fix certificate_stock RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage certificate_stock" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_select" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_insert" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_update" ON public.certificate_stock;
DROP POLICY IF EXISTS "certificate_stock_delete" ON public.certificate_stock;

CREATE POLICY "Super admins can manage certificate_stock"
  ON public.certificate_stock FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant certificate_stock"
  ON public.certificate_stock FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant admins can manage own tenant certificate_stock"
  ON public.certificate_stock FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can insert certificate_stock"
  ON public.certificate_stock FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 3. Fix certificate_sales RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage certificate_sales" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_select" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_insert" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_update" ON public.certificate_sales;
DROP POLICY IF EXISTS "certificate_sales_delete" ON public.certificate_sales;

CREATE POLICY "Super admins can manage certificate_sales"
  ON public.certificate_sales FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant certificate_sales"
  ON public.certificate_sales FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant admins can manage own tenant certificate_sales"
  ON public.certificate_sales FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can insert certificate_sales"
  ON public.certificate_sales FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 4. Fix certificate_stock_movements RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage certificate_stock_movements" ON public.certificate_stock_movements;
DROP POLICY IF EXISTS "certificate_stock_movements_select" ON public.certificate_stock_movements;
DROP POLICY IF EXISTS "certificate_stock_movements_insert" ON public.certificate_stock_movements;

CREATE POLICY "Super admins can manage certificate_stock_movements"
  ON public.certificate_stock_movements FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant stock_movements"
  ON public.certificate_stock_movements FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can insert stock_movements"
  ON public.certificate_stock_movements FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 5. Fix accounting_expenses RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage accounting_expenses" ON public.accounting_expenses;

CREATE POLICY "Super admins can manage accounting_expenses"
  ON public.accounting_expenses FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage own tenant accounting_expenses"
  ON public.accounting_expenses FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can view own tenant accounting_expenses"
  ON public.accounting_expenses FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 6. Fix accounting_income RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage accounting_income" ON public.accounting_income;

CREATE POLICY "Super admins can manage accounting_income"
  ON public.accounting_income FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage own tenant accounting_income"
  ON public.accounting_income FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can view own tenant accounting_income"
  ON public.accounting_income FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 7. Fix accounting_receivables RLS
-- =============================================
DROP POLICY IF EXISTS "Admins can manage accounting_receivables" ON public.accounting_receivables;

CREATE POLICY "Super admins can manage accounting_receivables"
  ON public.accounting_receivables FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage own tenant accounting_receivables"
  ON public.accounting_receivables FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant users can view own tenant accounting_receivables"
  ON public.accounting_receivables FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- =============================================
-- 8. Fix company_bank_accounts RLS (uses company_id -> tenant via companies)
-- =============================================
DROP POLICY IF EXISTS "bank_accounts_select" ON public.company_bank_accounts;
DROP POLICY IF EXISTS "bank_accounts_insert" ON public.company_bank_accounts;
DROP POLICY IF EXISTS "bank_accounts_update" ON public.company_bank_accounts;
DROP POLICY IF EXISTS "bank_accounts_delete" ON public.company_bank_accounts;

CREATE POLICY "Super admins can manage bank_accounts"
  ON public.company_bank_accounts FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant bank_accounts"
  ON public.company_bank_accounts FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can manage own tenant bank_accounts"
  ON public.company_bank_accounts FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can insert bank_accounts"
  ON public.company_bank_accounts FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Company members can view own bank_accounts"
  ON public.company_bank_accounts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = company_bank_accounts.company_id
      AND company_members.user_id = auth.uid()
      AND company_members.status = 'ativo'
    )
  );

-- =============================================
-- 9. Fix company_bank_statements RLS
-- =============================================
DROP POLICY IF EXISTS "statements_select" ON public.company_bank_statements;
DROP POLICY IF EXISTS "statements_insert" ON public.company_bank_statements;
DROP POLICY IF EXISTS "statements_update" ON public.company_bank_statements;
DROP POLICY IF EXISTS "statements_delete" ON public.company_bank_statements;

CREATE POLICY "Super admins can manage bank_statements"
  ON public.company_bank_statements FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant bank_statements"
  ON public.company_bank_statements FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant admins can manage own tenant bank_statements"
  ON public.company_bank_statements FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can insert bank_statements"
  ON public.company_bank_statements FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Company members can view own bank_statements"
  ON public.company_bank_statements FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = company_bank_statements.company_id
      AND company_members.user_id = auth.uid()
      AND company_members.status = 'ativo'
    )
  );
