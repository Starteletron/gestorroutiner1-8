-- Tenant isolation for office settings + global catalogs
-- Ensures each office (tenant) has its own configuration and catalog data.

BEGIN;

-- 1) Add tenant_id columns (nullable first for backfill)
ALTER TABLE public.office_settings ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.obligation_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.document_type_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.installment_type_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE public.tax_catalog ADD COLUMN IF NOT EXISTS tenant_id uuid;

-- 2) Backfill existing rows to Aliar tenant (fallback to first tenant if name changes)
WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.office_settings os
SET tenant_id = (SELECT id FROM default_tenant)
WHERE os.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.obligation_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.document_type_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.installment_type_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

WITH default_tenant AS (
  SELECT COALESCE(
    (SELECT id FROM public.tenants WHERE nome = 'Aliar Contabilidade' LIMIT 1),
    (SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1)
  ) AS id
)
UPDATE public.tax_catalog t
SET tenant_id = (SELECT id FROM default_tenant)
WHERE t.tenant_id IS NULL;

-- 3) Enforce NOT NULL after backfill
ALTER TABLE public.office_settings ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.obligation_catalog ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.document_type_catalog ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.installment_type_catalog ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.tax_catalog ALTER COLUMN tenant_id SET NOT NULL;

-- 4) Constraints / indexes
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'office_settings_tenant_key_unique'
  ) THEN
    ALTER TABLE public.office_settings
      ADD CONSTRAINT office_settings_tenant_key_unique UNIQUE (tenant_id, key);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_office_settings_tenant_id ON public.office_settings (tenant_id);
CREATE INDEX IF NOT EXISTS idx_obligation_catalog_tenant_id ON public.obligation_catalog (tenant_id);
CREATE INDEX IF NOT EXISTS idx_document_type_catalog_tenant_id ON public.document_type_catalog (tenant_id);
CREATE INDEX IF NOT EXISTS idx_installment_type_catalog_tenant_id ON public.installment_type_catalog (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tax_catalog_tenant_id ON public.tax_catalog (tenant_id);

-- 5) Replace RLS policies with tenant-aware policies
-- Office settings
DROP POLICY IF EXISTS "Admins can manage office settings" ON public.office_settings;
DROP POLICY IF EXISTS "Internal users can view office settings" ON public.office_settings;

CREATE POLICY "Tenant users can view office settings"
ON public.office_settings
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage office settings"
ON public.office_settings
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- obligation_catalog
DROP POLICY IF EXISTS "Admins can manage obligation_catalog" ON public.obligation_catalog;
DROP POLICY IF EXISTS "Internal users can view obligation_catalog" ON public.obligation_catalog;
DROP POLICY IF EXISTS "Usuários autenticados podem ver catálogo de obrigações" ON public.obligation_catalog;

CREATE POLICY "Tenant users can view obligation catalog"
ON public.obligation_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage obligation catalog"
ON public.obligation_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- document_type_catalog
DROP POLICY IF EXISTS "Admins can manage document types" ON public.document_type_catalog;
DROP POLICY IF EXISTS "Internal users can view document types" ON public.document_type_catalog;

CREATE POLICY "Tenant users can view document type catalog"
ON public.document_type_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage document type catalog"
ON public.document_type_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- installment_type_catalog
DROP POLICY IF EXISTS "Admins can manage installment types" ON public.installment_type_catalog;
DROP POLICY IF EXISTS "Internal users can view installment types" ON public.installment_type_catalog;

CREATE POLICY "Tenant users can view installment type catalog"
ON public.installment_type_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage installment type catalog"
ON public.installment_type_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

-- tax_catalog
DROP POLICY IF EXISTS "Admins can manage tax_catalog" ON public.tax_catalog;
DROP POLICY IF EXISTS "Authenticated users can view tax_catalog" ON public.tax_catalog;
DROP POLICY IF EXISTS "Internal users can view tax_catalog" ON public.tax_catalog;

CREATE POLICY "Tenant users can view tax catalog"
ON public.tax_catalog
FOR SELECT
USING (
  public.is_super_admin(auth.uid())
  OR (
    auth.uid() IS NOT NULL
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

CREATE POLICY "Tenant admins can manage tax catalog"
ON public.tax_catalog
FOR ALL
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND tenant_id = (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);

COMMIT;
