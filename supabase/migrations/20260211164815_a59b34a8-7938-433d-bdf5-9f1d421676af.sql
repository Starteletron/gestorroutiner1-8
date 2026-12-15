
-- 1. Add tenant_id to user_access_logs
ALTER TABLE public.user_access_logs ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

-- 2. Fix user_access_logs RLS: tenant users only see their tenant's logs
DROP POLICY IF EXISTS "Internal users can view all access logs" ON public.user_access_logs;
DROP POLICY IF EXISTS "Admins can delete access logs" ON public.user_access_logs;

CREATE POLICY "Super admins can view all access logs"
  ON public.user_access_logs FOR SELECT
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant users can view own tenant access logs"
  ON public.user_access_logs FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Super admins can delete access logs"
  ON public.user_access_logs FOR DELETE
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can delete own tenant access logs"
  ON public.user_access_logs FOR DELETE
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- 3. Fix calendar_events RLS: tenant isolation
DROP POLICY IF EXISTS "Internal users can view calendar_events" ON public.calendar_events;
DROP POLICY IF EXISTS "Admins can manage calendar_events" ON public.calendar_events;
DROP POLICY IF EXISTS "Internal users can insert calendar_events" ON public.calendar_events;
DROP POLICY IF EXISTS "Internal users can manage own calendar_events" ON public.calendar_events;

CREATE POLICY "Super admins can manage all calendar_events"
  ON public.calendar_events FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant calendar_events"
  ON public.calendar_events FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND (
      -- Events linked to companies in the same tenant
      company_id IN (
        SELECT c.id FROM public.companies c 
        WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
      )
      -- Or events created by users in same tenant (no company linked)
      OR (company_id IS NULL AND created_by IN (
        SELECT p.id FROM public.profiles p 
        WHERE p.tenant_id = public.get_user_tenant_id(auth.uid())
      ))
    )
  );

CREATE POLICY "Tenant internal users can insert calendar_events"
  ON public.calendar_events FOR INSERT
  WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Tenant internal users can manage own calendar_events"
  ON public.calendar_events FOR ALL
  USING (
    public.is_internal_user(auth.uid())
    AND (created_by = auth.uid() OR assigned_to = auth.uid())
  );

-- 4. Fix company_processes RLS: tenant isolation
DROP POLICY IF EXISTS "Admins e internos podem ver todos os processos" ON public.company_processes;
DROP POLICY IF EXISTS "Internal users can view company_processes" ON public.company_processes;
DROP POLICY IF EXISTS "Admins can manage company_processes" ON public.company_processes;
DROP POLICY IF EXISTS "Admins e internos podem atualizar processos" ON public.company_processes;
DROP POLICY IF EXISTS "Admins e internos podem criar processos" ON public.company_processes;
DROP POLICY IF EXISTS "Admins podem deletar processos" ON public.company_processes;
DROP POLICY IF EXISTS "Users with processual department can manage company_processes" ON public.company_processes;

CREATE POLICY "Super admins can manage all company_processes"
  ON public.company_processes FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant internal users can view own tenant processes"
  ON public.company_processes FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant admins can manage own tenant processes"
  ON public.company_processes FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant processual users can manage own tenant processes"
  ON public.company_processes FOR ALL
  USING (
    public.is_internal_user(auth.uid())
    AND public.user_has_department(auth.uid(), 'processual'::department_type)
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can insert processes"
  ON public.company_processes FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

CREATE POLICY "Tenant internal users can update processes"
  ON public.company_processes FOR UPDATE
  USING (
    public.is_internal_user(auth.uid())
    AND company_id IN (
      SELECT c.id FROM public.companies c 
      WHERE c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

-- Keep the client policy
-- "Clientes podem ver processos da sua empresa" already exists and is fine
