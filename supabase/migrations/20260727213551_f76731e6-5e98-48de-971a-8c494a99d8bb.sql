
-- 1. company_documents: respeitar visibilidade
DROP POLICY IF EXISTS "Company members can view own company documents" ON public.company_documents;
CREATE POLICY "Company members can view own company documents"
ON public.company_documents FOR SELECT TO authenticated
USING (
  COALESCE(visibilidade, 'cliente') <> 'interno'
  AND company_id IN (SELECT cm.company_id FROM public.company_members cm WHERE cm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "External users can view own company documents" ON public.company_documents;
CREATE POLICY "External users can view own company documents"
ON public.company_documents FOR SELECT TO authenticated
USING (
  COALESCE(visibilidade, 'cliente') <> 'interno'
  AND company_id IN (SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid() AND p.company_id IS NOT NULL)
);

-- 2. fiscal_workflow_subtask_executions
DROP POLICY IF EXISTS "Enable all for authenticated users subtask exec" ON public.fiscal_workflow_subtask_executions;
CREATE POLICY "Scoped access to fiscal subtask executions"
ON public.fiscal_workflow_subtask_executions FOR ALL TO authenticated
USING (
  public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.fiscal_workflow_executions e
    WHERE e.id = fiscal_workflow_subtask_executions.workflow_execution_id
      AND public.can_access_company(auth.uid(), e.company_id)
  )
)
WITH CHECK (
  public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.fiscal_workflow_executions e
    WHERE e.id = fiscal_workflow_subtask_executions.workflow_execution_id
      AND public.can_access_company(auth.uid(), e.company_id)
  )
);

-- 3. obligation_subtasks: leitura para autenticados, escrita para internos/admin
DROP POLICY IF EXISTS "Enable all for authenticated users" ON public.obligation_subtasks;
CREATE POLICY "Obligation subtasks readable by authenticated"
ON public.obligation_subtasks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Obligation subtasks managed by internal users"
ON public.obligation_subtasks FOR INSERT TO authenticated
WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Obligation subtasks updatable by internal users"
ON public.obligation_subtasks FOR UPDATE TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Obligation subtasks deletable by internal users"
ON public.obligation_subtasks FOR DELETE TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 4. process_accesses: remover policy ampla
DROP POLICY IF EXISTS "Process accesses are viewable by internal users" ON public.process_accesses;

-- 5. viability_analyses e catálogos
DROP POLICY IF EXISTS "Manage analyses" ON public.viability_analyses;
CREATE POLICY "Manage own tenant analyses"
ON public.viability_analyses FOR ALL TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR created_by = auth.uid()
  OR (tenant_id IS NOT NULL AND tenant_id = public.get_user_tenant_id(auth.uid()))
  OR (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR created_by = auth.uid()
  OR (tenant_id IS NOT NULL AND tenant_id = public.get_user_tenant_id(auth.uid()))
  OR (company_id IS NOT NULL AND public.can_access_company(auth.uid(), company_id))
);

DROP POLICY IF EXISTS "Manage regimes" ON public.viability_tax_regimes;
CREATE POLICY "Read regimes" ON public.viability_tax_regimes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage regimes" ON public.viability_tax_regimes FOR ALL TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_super_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()) OR public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Manage taxes" ON public.viability_taxes;
CREATE POLICY "Read viability taxes" ON public.viability_taxes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage viability taxes" ON public.viability_taxes FOR ALL TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_super_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()) OR public.is_super_admin(auth.uid()));

-- 6. warehouse_expedition_unlinked_items: remover policy fraca
DROP POLICY IF EXISTS "Users can manage unlinked items for their company expeditions" ON public.warehouse_expedition_unlinked_items;

-- 7. Storage: fiscal-documents privado
DROP POLICY IF EXISTS "Public read fiscal-documents" ON storage.objects;
CREATE POLICY "Company members read fiscal-documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'fiscal-documents'
  AND (
    public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND public.is_member_of_company_or_parent(auth.uid(), NULLIF((storage.foldername(name))[1], '')::uuid)
    )
  )
);

-- 8. office-assets: escrita restrita à pasta da própria empresa
DROP POLICY IF EXISTS "Company members can upload office assets" ON storage.objects;
CREATE POLICY "Company members can upload office assets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'office-assets'
  AND (
    public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND public.is_member_of_company_or_parent(auth.uid(), NULLIF((storage.foldername(name))[1], '')::uuid)
    )
  )
);

DROP POLICY IF EXISTS "Company members can update office assets" ON storage.objects;
CREATE POLICY "Company members can update office assets"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'office-assets'
  AND (
    public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND public.is_member_of_company_or_parent(auth.uid(), NULLIF((storage.foldername(name))[1], '')::uuid)
    )
  )
);

-- 9. Buckets públicos: impedir listagem anônima (URLs públicas continuam funcionando via CDN)
DROP POLICY IF EXISTS "Anyone can view avatars" ON storage.objects;
CREATE POLICY "Authenticated can list avatars" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Anyone can view damage photos" ON storage.objects;
CREATE POLICY "Authenticated can list damage photos" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'damage-photos');

DROP POLICY IF EXISTS "Anyone can view office assets" ON storage.objects;
CREATE POLICY "Authenticated can list office assets" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'office-assets');

DROP POLICY IF EXISTS "Anyone can view product images" ON storage.objects;
CREATE POLICY "Authenticated can list product images" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'product-images');

-- 10. search_path fixo
ALTER FUNCTION public.food_touch_updated_at() SET search_path = public;
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;
ALTER FUNCTION public.update_waveerp_updated_at_column() SET search_path = public;

-- 11. Revogar EXECUTE de anon em funções SECURITY DEFINER (exceto as públicas do site/loja)
DO $$
DECLARE
  r RECORD;
  keep text[] := ARRAY[
    'login_site_v2','store_customer_login','get_public_kit_data','get_store_customer_orders',
    'submit_store_order_pickup_data','validate_registration_token'
  ];
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig, p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    IF NOT (r.proname = ANY(keep)) THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', r.sig);
    END IF;
  END LOOP;
END $$;
