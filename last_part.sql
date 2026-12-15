AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, new_value)
    VALUES (NEW.id, NEW.company_id, auth.uid(), 'created', NULL, NEW.status);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'status_changed', 'status', OLD.status, NEW.status);
    END IF;
    IF NEW.motivo IS DISTINCT FROM OLD.motivo THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'motivo', OLD.motivo, NEW.motivo);
    END IF;
    IF NEW.descricao IS DISTINCT FROM OLD.descricao THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'descricao', OLD.descricao, NEW.descricao);
    END IF;
    IF NEW.observacoes IS DISTINCT FROM OLD.observacoes THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'observacoes', OLD.observacoes, NEW.observacoes);
    END IF;
    IF NEW.quantidade IS DISTINCT FROM OLD.quantidade THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'quantidade', OLD.quantidade::text, NEW.quantidade::text);
    END IF;
    IF COALESCE(array_length(NEW.fotos,1),0) IS DISTINCT FROM COALESCE(array_length(OLD.fotos,1),0) THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'fotos',
        COALESCE(array_length(OLD.fotos,1),0)::text, COALESCE(array_length(NEW.fotos,1),0)::text);
    END IF;
    IF jsonb_array_length(COALESCE(NEW.documentos,'[]'::jsonb)) IS DISTINCT FROM jsonb_array_length(COALESCE(OLD.documentos,'[]'::jsonb)) THEN
      INSERT INTO public.product_damage_history(damage_id, company_id, user_id, action, field, old_value, new_value)
      VALUES (NEW.id, NEW.company_id, auth.uid(), 'updated', 'documentos',
        jsonb_array_length(COALESCE(OLD.documentos,'[]'::jsonb))::text,
        jsonb_array_length(COALESCE(NEW.documentos,'[]'::jsonb))::text);
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_product_damage_changes ON public.product_damages;
CREATE TRIGGER trg_log_product_damage_changes
AFTER INSERT OR UPDATE ON public.product_damages
FOR EACH ROW EXECUTE FUNCTION public.log_product_damage_changes();

-- ==== FILE: 20260614123513_87d37993-cc4d-4783-b7b4-b5766a322506.sql ====
ALTER TABLE public.company_demands ALTER COLUMN company_id DROP NOT NULL;
-- ==== FILE: 20260614124254_f5de1fe2-70f9-4505-ba9e-d05e5ac5292e.sql ====

CREATE TABLE IF NOT EXISTS public.product_internal_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  product_id uuid,
  serial_number_id uuid,
  motivo text NOT NULL,
  descricao text,
  observacoes text,
  status text NOT NULL DEFAULT 'em_uso',
  quantidade integer NOT NULL DEFAULT 1,
  fotos text[] DEFAULT ARRAY[]::text[],
  documentos jsonb NOT NULL DEFAULT '[]'::jsonb,
  responsaveis uuid[] DEFAULT ARRAY[]::uuid[],
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_internal_uses TO authenticated;
GRANT ALL ON public.product_internal_uses TO service_role;

ALTER TABLE public.product_internal_uses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members read internal uses" ON public.product_internal_uses
  FOR SELECT USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members insert internal uses" ON public.product_internal_uses
  FOR INSERT WITH CHECK (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members update internal uses" ON public.product_internal_uses
  FOR UPDATE USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Company members delete internal uses" ON public.product_internal_uses
  FOR DELETE USING (is_company_member(auth.uid(), company_id));
CREATE POLICY "Internal users manage internal uses" ON public.product_internal_uses
  FOR ALL USING (is_internal_user(auth.uid()) AND can_access_company(auth.uid(), company_id));

CREATE INDEX IF NOT EXISTS idx_product_internal_uses_company ON public.product_internal_uses(company_id);
CREATE INDEX IF NOT EXISTS idx_product_internal_uses_serial ON public.product_internal_uses(serial_number_id);
CREATE INDEX IF NOT EXISTS idx_product_internal_uses_product ON public.product_internal_uses(product_id);

CREATE TRIGGER update_product_internal_uses_updated_at
  BEFORE UPDATE ON public.product_internal_uses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260615180455_ad7daba1-1723-4bfa-bb13-aab1c3103131.sql ====

CREATE TABLE public.demand_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  demand_id UUID NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  concluida BOOLEAN NOT NULL DEFAULT false,
  ordem INTEGER NOT NULL DEFAULT 0,
  concluida_em TIMESTAMPTZ,
  concluida_por UUID,
  criado_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_demand_subtasks_demand_id ON public.demand_subtasks(demand_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_subtasks TO authenticated;
GRANT ALL ON public.demand_subtasks TO service_role;

ALTER TABLE public.demand_subtasks ENABLE ROW LEVEL SECURITY;

-- Mirror access from parent demand: anyone who can see the demand can manage its subtasks
CREATE POLICY "View subtasks if can view demand"
  ON public.demand_subtasks FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Insert subtasks if can view demand"
  ON public.demand_subtasks FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Update subtasks if can view demand"
  ON public.demand_subtasks FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE POLICY "Delete subtasks if can view demand"
  ON public.demand_subtasks FOR DELETE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_demands d WHERE d.id = demand_id));

CREATE TRIGGER update_demand_subtasks_updated_at
  BEFORE UPDATE ON public.demand_subtasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260616012914_6e331f5d-2cce-44e3-8430-be122506acd4.sql ====

CREATE TABLE IF NOT EXISTS public.accounting_expense_monthly_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  expense_id UUID NOT NULL REFERENCES public.accounting_expenses(id) ON DELETE CASCADE,
  ano_mes TEXT NOT NULL,
  pago BOOLEAN NOT NULL DEFAULT true,
  data_pagamento DATE,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (expense_id, ano_mes)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounting_expense_monthly_payments TO authenticated;
GRANT ALL ON public.accounting_expense_monthly_payments TO service_role;

ALTER TABLE public.accounting_expense_monthly_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins can manage expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR ALL
  USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins manage own expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR ALL
  USING (
    public.is_admin(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

CREATE POLICY "Tenant internal users view expense_monthly_payments"
  ON public.accounting_expense_monthly_payments FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
    AND tenant_id IS NOT NULL
    AND tenant_id = public.get_user_tenant_id(auth.uid())
  );

-- ==== FILE: 20260616130503_f476b7ae-27ed-4d6d-96c6-91f1203073f2.sql ====
CREATE POLICY "Branch users can view matriz warehouses"
ON public.warehouses
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.companies c
    JOIN public.company_members cm
      ON cm.company_id = c.id
     AND cm.user_id = auth.uid()
     AND cm.status = 'ativo'
    WHERE c.matriz_id = warehouses.company_id
  )
);
-- ==== FILE: 20260616193335_9eb56c24-b5d6-4293-a674-8439f62427ee.sql ====
ALTER TABLE public.warehouse_expeditions ADD COLUMN IF NOT EXISTS acao_em TIMESTAMPTZ;
-- ==== FILE: 20260624232813_19a20b20-9c01-41c4-99b8-e4c9002ba352.sql ====
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS nota_xml_url text;
-- ==== FILE: 20260625004738_80bcd431-cc53-4850-90a0-99de782cdc3a.sql ====
DROP POLICY IF EXISTS "Users can view expeditions of accessible companies" ON public.warehouse_expeditions;
DROP POLICY IF EXISTS "Users can update expeditions of accessible companies" ON public.warehouse_expeditions;
DROP POLICY IF EXISTS "Users can delete expeditions of accessible companies" ON public.warehouse_expeditions;

CREATE POLICY "Users can view expeditions of accessible companies"
ON public.warehouse_expeditions FOR SELECT
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Users can update expeditions of accessible companies"
ON public.warehouse_expeditions FOR UPDATE
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Users can delete expeditions of accessible companies"
ON public.warehouse_expeditions FOR DELETE
USING (can_access_company(auth.uid(), company_id) OR is_member_of_company_or_parent(auth.uid(), company_id));
-- ==== FILE: 20260625121241_37c9a849-2ba1-48fa-b500-793429cb5e48.sql ====
ALTER TABLE public.purchase_items 
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS ncm text,
  ADD COLUMN IF NOT EXISTS cfop text,
  ADD COLUMN IF NOT EXISTS cest text;
-- ==== FILE: 20260625140528_e80f2b8a-a990-47c3-8592-c5fd97ddcdf3.sql ====
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS codigo_fiscal TEXT;
-- ==== FILE: 20260626024110_dc1599e3-57bc-4c2a-99e0-e01e7ef60c20.sql ====

-- Sales: Spedy tracking columns
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS spedy_order_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_status TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_model TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_number TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_xml_url TEXT,
  ADD COLUMN IF NOT EXISTS spedy_invoice_pdf_url TEXT;

-- Integration logs
CREATE TABLE IF NOT EXISTS public.spedy_integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'POST',
  status_code INTEGER,
  request JSONB,
  response JSONB,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.spedy_integration_logs TO authenticated;
GRANT ALL ON public.spedy_integration_logs TO service_role;

ALTER TABLE public.spedy_integration_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view spedy logs"
  ON public.spedy_integration_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

CREATE INDEX IF NOT EXISTS spedy_integration_logs_company_idx
  ON public.spedy_integration_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS spedy_integration_logs_sale_idx
  ON public.spedy_integration_logs(sale_id);

-- ==== FILE: 20260626025230_a9b647f7-d03b-4fd3-84ce-d77eea7b97b6.sql ====

DROP POLICY IF EXISTS "Admins can manage fiscal settings" ON public.fiscal_settings;
DROP POLICY IF EXISTS "Admins can view fiscal settings" ON public.fiscal_settings;

CREATE POLICY "Tenant members can view fiscal settings"
ON public.fiscal_settings FOR SELECT
TO authenticated
USING (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Tenant members can insert fiscal settings"
ON public.fiscal_settings FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Tenant members can update fiscal settings"
ON public.fiscal_settings FOR UPDATE
TO authenticated
USING (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
)
WITH CHECK (
  tenant_id = public.get_user_tenant_id(auth.uid())
  OR public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.company_members cm
    JOIN public.companies c ON c.id = cm.company_id
    WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND c.tenant_id = fiscal_settings.tenant_id
  )
);

CREATE POLICY "Admins can delete fiscal settings"
ON public.fiscal_settings FOR DELETE
TO authenticated
USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- ==== FILE: 20260626155129_38dc8936-ade5-485e-a511-82123af32d01.sql ====
UPDATE public.companies
SET configuracoes = configuracoes
  || jsonb_build_object(
    'pdv_habilitado', true,
    'pdv_habilitado_vendas', true,
    'pdv_habilitado_clientes', true,
    'pdv_habilitado_entregas', true,
    'pdv_habilitado_vendedores', true,
    'pdv_habilitado_analytics', true,
    'pdv_habilitado_historico', true,
    'pdv_habilitado_pedidos_site', true,
    'pdv_habilitado_filiais', true
  )
WHERE id = '491d9191-c95b-47e0-97e9-437c60a9f728';
-- ==== FILE: 20260626161500_ad7b75f0-42fe-4085-8744-2a2a289e37da.sql ====

-- 1. Update CHECK constraint to allow 'cancelado'
ALTER TABLE public.warehouse_expeditions DROP CONSTRAINT IF EXISTS warehouse_expeditions_status_check;
ALTER TABLE public.warehouse_expeditions
  ADD CONSTRAINT warehouse_expeditions_status_check
  CHECK (status IN ('pendente', 'separando', 'separado', 'expedido', 'concluido', 'cancelado'));

-- 2. Update trigger function to handle reversal on cancel
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_company_id UUID;
BEGIN
  -- Forward: status entering 'expedido'/'concluido' -> debit stock + mark SN vendido
  IF (NEW.status IN ('expedido', 'concluido'))
     AND (TG_OP = 'INSERT' OR OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
    FOR item IN
        SELECT i.id AS item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        target_company_id := COALESCE(item.source_company_id, NEW.company_id);

        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements
            WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'saida'
            AND (notes LIKE '%Item ID: ' || item.item_id || '%')
        ) THEN
            INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
            VALUES (target_company_id, item.product_id, 'saida', item.quantity, NEW.id, NEW.created_by,
                   'Saída automática - Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Item ID: ' || item.item_id);

            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers
                SET status = 'vendido', updated_at = now()
                WHERE id = ANY(item.serial_number_ids);
            END IF;
        END IF;
    END LOOP;
  END IF;

  -- Reverse: status leaving 'expedido'/'concluido' to 'cancelado' -> restore stock + SN
  IF TG_OP = 'UPDATE'
     AND NEW.status = 'cancelado'
     AND OLD.status IN ('expedido', 'concluido') THEN
    FOR item IN
        SELECT i.id AS item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
        FROM public.warehouse_expedition_items i
        WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL
    LOOP
        target_company_id := COALESCE(item.source_company_id, NEW.company_id);

        -- Insert compensating 'entrada' movement (only once per item)
        IF NOT EXISTS (
            SELECT 1 FROM public.stock_movements
            WHERE reference_id = NEW.id AND product_id = item.product_id AND type = 'entrada'
            AND (notes LIKE '%Cancelamento Item ID: ' || item.item_id || '%')
        ) THEN
            INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
            VALUES (target_company_id, item.product_id, 'entrada', item.quantity, NEW.id, NEW.created_by,
                   'Estorno - Cancelamento Expedição ' || COALESCE(NEW.numero_nota, NEW.id::text) || ' - Cancelamento Item ID: ' || item.item_id);

            IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                UPDATE public.product_serial_numbers
                SET status = 'disponivel', updated_at = now()
                WHERE id = ANY(item.serial_number_ids);
            END IF;
        END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

-- ==== FILE: 20260627021215_8d99aeb8-8e14-4cd1-8792-34005f454a22.sql ====
ALTER TABLE public.sale_items ADD COLUMN IF NOT EXISTS serial_number text;
-- ==== FILE: 20260628234914_e8d9a683-48b1-4faf-a68d-39468af467cb.sql ====

CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    should_process BOOLEAN := FALSE;
    should_reverse BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_reverse := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id;
            target_status := NEW.status;
            target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        SELECT status, company_id, created_by, numero_nota 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        IF target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        SELECT status, company_id, created_by, title 
        INTO target_status, target_company_id, target_created_by, target_ref_name
        FROM public.warehouse_separations WHERE id = NEW.separation_id;
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
            target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
            should_process := TRUE;
        END IF;
    END IF;

    IF should_process THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, expedition_id as parent_id FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id, separation_id as parent_id FROM public.warehouse_separation_items
            ) i 
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                    AND product_id = item.product_id 
                    AND type = 'saida' 
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by, 
                            'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    IF should_reverse THEN
        FOR item IN 
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM public.warehouse_expedition_items i
            WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                -- Evita reverter duas vezes
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements 
                    WHERE reference_id = target_id 
                    AND product_id = item.product_id 
                    AND type = 'entrada' 
                    AND notes LIKE '%Reversão Item ID: ' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'entrada', item.quantity, target_id, target_created_by,
                            target_ref_name || ' - Reversão Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'disponivel', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status = 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260630163918_653a171e-dcfb-4644-890d-842e57d8db35.sql ====

-- 1) Audit table
CREATE TABLE IF NOT EXISTS public.kit_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  kit_id uuid REFERENCES public.product_kits(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('desmontar','substituir')),
  removed_serial_id uuid,
  removed_serial_number text,
  added_serial_id uuid,
  added_serial_number text,
  product_id uuid,
  reason text NOT NULL DEFAULT 'Venda em Unidade',
  reference_table text,
  reference_id uuid,
  performed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.kit_change_history TO authenticated;
GRANT ALL ON public.kit_change_history TO service_role;

ALTER TABLE public.kit_change_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view kit change history"
  ON public.kit_change_history FOR SELECT
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id)
         OR public.is_admin(auth.uid())
         OR public.is_internal_user(auth.uid()));

CREATE INDEX IF NOT EXISTS kit_change_history_company_idx ON public.kit_change_history(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS kit_change_history_ref_idx ON public.kit_change_history(reference_table, reference_id);

-- 2) Columns on separation/expedition items
ALTER TABLE public.warehouse_separation_items
  ADD COLUMN IF NOT EXISTS kit_action text CHECK (kit_action IN ('desmontar','substituir')),
  ADD COLUMN IF NOT EXISTS source_kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kit_replacement_serial_id uuid REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL;

ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS kit_action text CHECK (kit_action IN ('desmontar','substituir')),
  ADD COLUMN IF NOT EXISTS source_kit_instance_id uuid REFERENCES public.kit_instances(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kit_replacement_serial_id uuid REFERENCES public.product_serial_numbers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

-- 3) Helper: process a single item's kit_action
CREATE OR REPLACE FUNCTION public._apply_kit_action_for_item(
  p_company_id uuid,
  p_source_kit_instance_id uuid,
  p_kit_action text,
  p_serial_id uuid,
  p_replacement_serial_id uuid,
  p_product_id uuid,
  p_reference_table text,
  p_reference_id uuid,
  p_performed_by uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kit_id uuid;
  v_removed_sn text;
  v_added_sn text;
  v_comp RECORD;
BEGIN
  IF p_kit_action IS NULL OR p_source_kit_instance_id IS NULL THEN
    RETURN;
  END IF;

  SELECT kit_id INTO v_kit_id FROM public.kit_instances WHERE id = p_source_kit_instance_id;
  SELECT serial_number INTO v_removed_sn FROM public.product_serial_numbers WHERE id = p_serial_id;

  IF p_kit_action = 'substituir' AND p_replacement_serial_id IS NOT NULL THEN
    SELECT serial_number INTO v_added_sn FROM public.product_serial_numbers WHERE id = p_replacement_serial_id;

    -- swap: replacement enters kit, original leaves
    UPDATE public.kit_instance_serials
      SET serial_number_id = p_replacement_serial_id
      WHERE kit_instance_id = p_source_kit_instance_id
        AND serial_number_id = p_serial_id;

    UPDATE public.product_serial_numbers SET status = 'em_kit', updated_at = now()
      WHERE id = p_replacement_serial_id;
    -- original SN status will be set to 'vendido' by the existing expedition logic

    INSERT INTO public.kit_change_history
      (company_id, kit_instance_id, kit_id, action, removed_serial_id, removed_serial_number,
       added_serial_id, added_serial_number, product_id, reason, reference_table, reference_id, performed_by)
    VALUES
      (p_company_id, p_source_kit_instance_id, v_kit_id, 'substituir', p_serial_id, v_removed_sn,
       p_replacement_serial_id, v_added_sn, p_product_id, 'Venda em Unidade', p_reference_table, p_reference_id, p_performed_by);

  ELSIF p_kit_action = 'desmontar' THEN
    -- Release all other components of the kit back to 'disponivel'
    FOR v_comp IN
      SELECT serial_number_id FROM public.kit_instance_serials
      WHERE kit_instance_id = p_source_kit_instance_id
        AND serial_number_id <> p_serial_id
    LOOP
      UPDATE public.product_serial_numbers
        SET status = 'disponivel', updated_at = now()
        WHERE id = v_comp.serial_number_id;
    END LOOP;

    -- Remove components and mark instance as desmontado
    DELETE FROM public.kit_instance_serials WHERE kit_instance_id = p_source_kit_instance_id;
    UPDATE public.kit_instances
      SET status = 'desmontado', updated_at = now()
      WHERE id = p_source_kit_instance_id;

    INSERT INTO public.kit_change_history
      (company_id, kit_instance_id, kit_id, action, removed_serial_id, removed_serial_number,
       product_id, reason, reference_table, reference_id, performed_by)
    VALUES
      (p_company_id, p_source_kit_instance_id, v_kit_id, 'desmontar', p_serial_id, v_removed_sn,
       p_product_id, 'Venda em Unidade', p_reference_table, p_reference_id, p_performed_by);
  END IF;
END;
$$;

-- 4) Update v3 trigger to apply kit_action when expediting
CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    item RECORD;
    target_id UUID;
    target_status TEXT;
    target_company_id UUID;
    target_created_by UUID;
    target_ref_name TEXT;
    target_ref_table TEXT;
    should_process BOOLEAN := FALSE;
    should_reverse BOOLEAN := FALSE;
BEGIN
    IF TG_TABLE_NAME = 'warehouse_expeditions' THEN
        target_ref_table := 'warehouse_expeditions';
        IF (NEW.status IN ('expedido', 'concluido')) AND (OLD.status IS NULL OR OLD.status NOT IN ('expedido', 'concluido')) THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_process := TRUE;
        ELSIF NEW.status = 'cancelado' AND (OLD.status IS NULL OR OLD.status <> 'cancelado') THEN
            target_id := NEW.id; target_company_id := NEW.company_id; target_created_by := NEW.created_by;
            target_ref_name := 'Cancelamento Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text);
            should_reverse := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separations' THEN
        target_ref_table := 'warehouse_separations';
        IF (NEW.status = 'expedido') AND (OLD.status IS NULL OR OLD.status <> 'expedido') THEN
            target_id := NEW.id; target_status := NEW.status; target_company_id := NEW.company_id;
            target_created_by := NEW.created_by;
            target_ref_name := 'Separação ' || COALESCE(NEW.title, NEW.id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_expedition_items' THEN
        target_ref_table := 'warehouse_expeditions';
        SELECT status, company_id, created_by, numero_nota
          INTO target_status, target_company_id, target_created_by, target_ref_name
          FROM public.warehouse_expeditions WHERE id = NEW.expedition_id;
        IF target_status IN ('expedido', 'concluido') THEN
            target_id := NEW.expedition_id;
            target_ref_name := 'Expedição NF ' || COALESCE(target_ref_name, NEW.expedition_id::text);
            should_process := TRUE;
        END IF;
    ELSIF TG_TABLE_NAME = 'warehouse_separation_items' THEN
        target_ref_table := 'warehouse_separations';
        SELECT status, company_id, created_by, title
          INTO target_status, target_company_id, target_created_by, target_ref_name
          FROM public.warehouse_separations WHERE id = NEW.separation_id;
        IF target_status = 'expedido' THEN
            target_id := NEW.separation_id;
            target_ref_name := 'Separação ' || COALESCE(target_ref_name, NEW.separation_id::text);
            should_process := TRUE;
        END IF;
    END IF;

    IF should_process THEN
        FOR item IN
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id,
                   i.kit_action, i.source_kit_instance_id, i.kit_replacement_serial_id
            FROM (
                SELECT id, product_id, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       expedition_id as parent_id
                FROM public.warehouse_expedition_items
                UNION ALL
                SELECT id, product_id, quantity, serial_number_ids, source_company_id,
                       kit_action, source_kit_instance_id, kit_replacement_serial_id,
                       separation_id as parent_id
                FROM public.warehouse_separation_items
            ) i
            WHERE i.parent_id = target_id AND i.product_id IS NOT NULL
            AND (TG_TABLE_NAME IN ('warehouse_expeditions', 'warehouse_separations') OR i.id = NEW.id)
        LOOP
            DECLARE
                final_company_id UUID;
                v_sn UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);

                -- Apply kit action FIRST (so SN frees up before being marked vendido)
                IF item.kit_action IS NOT NULL AND item.source_kit_instance_id IS NOT NULL
                   AND item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids,1) > 0 THEN
                    v_sn := item.serial_number_ids[1];
                    PERFORM public._apply_kit_action_for_item(
                      final_company_id, item.source_kit_instance_id, item.kit_action,
                      v_sn, item.kit_replacement_serial_id, item.product_id,
                      target_ref_table, target_id, target_created_by
                    );
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements
                    WHERE reference_id = target_id
                    AND product_id = item.product_id
                    AND type = 'saida'
                    AND (notes LIKE '%Item ID: ' || item.item_id || '%' OR notes LIKE '%Item: ' || item.item_id || '%')
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'saida', item.quantity, target_id, target_created_by,
                            'Saída automática - ' || target_ref_name || ' - Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'vendido', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status != 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    IF should_reverse THEN
        FOR item IN
            SELECT i.id as item_id, i.product_id, i.quantity, i.serial_number_ids, i.source_company_id
            FROM public.warehouse_expedition_items i
            WHERE i.expedition_id = target_id AND i.product_id IS NOT NULL
        LOOP
            DECLARE
                final_company_id UUID;
            BEGIN
                final_company_id := COALESCE(item.source_company_id, target_company_id);
                IF NOT EXISTS (
                    SELECT 1 FROM public.stock_movements
                    WHERE reference_id = target_id
                    AND product_id = item.product_id
                    AND type = 'entrada'
                    AND notes LIKE '%Reversão Item ID: ' || item.item_id || '%'
                ) THEN
                    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
                    VALUES (final_company_id, item.product_id, 'entrada', item.quantity, target_id, target_created_by,
                            target_ref_name || ' - Reversão Item ID: ' || item.item_id);
                    IF item.serial_number_ids IS NOT NULL AND array_length(item.serial_number_ids, 1) > 0 THEN
                        UPDATE public.product_serial_numbers
                        SET status = 'disponivel', updated_at = now()
                        WHERE id = ANY(item.serial_number_ids) AND status = 'vendido';
                    END IF;
                END IF;
            END;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

-- ==== FILE: 20260701013441_ec261d79-fc40-4d56-b525-eb42f1e5a544.sql ====
ALTER TABLE public.fiscal_settings ADD COLUMN IF NOT EXISTS spedy_api_key_sandbox text;
ALTER TABLE public.fiscal_settings ADD COLUMN IF NOT EXISTS spedy_api_key_production text;
UPDATE public.fiscal_settings SET spedy_api_key_sandbox = spedy_api_key WHERE spedy_api_key_sandbox IS NULL AND (environment IS NULL OR environment = 'sandbox') AND spedy_api_key IS NOT NULL;
UPDATE public.fiscal_settings SET spedy_api_key_production = spedy_api_key WHERE spedy_api_key_production IS NULL AND environment = 'production' AND spedy_api_key IS NOT NULL;
-- ==== FILE: 20260701014354_386082ad-4d5c-42fe-94e3-ff011cfad808.sql ====

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cst_ibs text,
  ADD COLUMN IF NOT EXISTS aliquota_ibs numeric,
  ADD COLUMN IF NOT EXISTS cst_cbs text,
  ADD COLUMN IF NOT EXISTS aliquota_cbs numeric,
  ADD COLUMN IF NOT EXISTS codigo_beneficio_fiscal text,
  ADD COLUMN IF NOT EXISTS gtin text,
  ADD COLUMN IF NOT EXISTS peso_liquido numeric,
  ADD COLUMN IF NOT EXISTS peso_bruto numeric;

-- ==== FILE: 20260701125357_83d0e7f1-fd76-42d6-a164-1a504f6cc005.sql ====
CREATE POLICY "Company members can view their installment files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'installment-files'
  AND CASE
    WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN public.is_member_of_company_or_parent(auth.uid(), ((storage.foldername(name))[1])::uuid)
    ELSE false
  END
);
-- ==== FILE: 20260701130017_e8bb74d8-bcca-44e6-8b09-78975d0ab04a.sql ====

-- 1) Campos em companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_id TEXT,
  ADD COLUMN IF NOT EXISTS spedy_environment TEXT NOT NULL DEFAULT 'sandbox',
  ADD COLUMN IF NOT EXISTS spedy_connected BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS spedy_api_url TEXT,
  ADD COLUMN IF NOT EXISTS spedy_last_sync_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS spedy_api_key_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS certificate_status TEXT NOT NULL DEFAULT 'nao_enviado',
  ADD COLUMN IF NOT EXISTS certificate_type TEXT DEFAULT 'A1',
  ADD COLUMN IF NOT EXISTS certificate_valid_until DATE,
  ADD COLUMN IF NOT EXISTS certificate_holder_name TEXT,
  ADD COLUMN IF NOT EXISTS certificate_document TEXT,
  ADD COLUMN IF NOT EXISTS certificate_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS certificate_last_validation_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS certificate_message TEXT,
  ADD COLUMN IF NOT EXISTS certificate_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS certificate_password_encrypted BYTEA,
  ADD COLUMN IF NOT EXISTS fiscal_ready_to_issue BOOLEAN NOT NULL DEFAULT false;

-- 2) Tabela de logs fiscais
CREATE TABLE IF NOT EXISTS public.company_fiscal_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  request_payload JSONB,
  response_payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS idx_company_fiscal_logs_company ON public.company_fiscal_logs(company_id, created_at DESC);

GRANT SELECT, INSERT ON public.company_fiscal_logs TO authenticated;
GRANT ALL ON public.company_fiscal_logs TO service_role;

ALTER TABLE public.company_fiscal_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fiscal logs viewable by company members/admins"
  ON public.company_fiscal_logs FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

CREATE POLICY "Fiscal logs insertable by authorized users"
  ON public.company_fiscal_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  );

-- 3) Helper de autorização para configuração fiscal da empresa
CREATE OR REPLACE FUNCTION public.can_manage_company_fiscal(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.is_admin(_user_id)
    OR public.is_internal_user(_user_id)
    OR public.is_member_of_company_or_parent(_user_id, _company_id)
$$;

-- 4) RPCs para criptografar/descriptografar chave da Spedy e senha do certificado
CREATE OR REPLACE FUNCTION public.set_company_spedy_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET spedy_api_key_encrypted = CASE
           WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_api_key, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_company_certificate_password(p_company_id uuid, p_password text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET certificate_password_encrypted = CASE
           WHEN p_password IS NULL OR p_password = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_password, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_certificate_password(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT certificate_password_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

-- 5) Storage RLS para bucket privado 'company-certificates'
-- Convenção de caminho: <company_id>/<filename>
DROP POLICY IF EXISTS "Company certs read" ON storage.objects;
CREATE POLICY "Company certs read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs insert" ON storage.objects;
CREATE POLICY "Company certs insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs update" ON storage.objects;
CREATE POLICY "Company certs update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

DROP POLICY IF EXISTS "Company certs delete" ON storage.objects;
CREATE POLICY "Company certs delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'company-certificates'
    AND public.can_manage_company_fiscal(
      auth.uid(),
      NULLIF((storage.foldername(name))[1], '')::uuid
    )
  );

-- ==== FILE: 20260701131319_65ec6623-cdd2-4dee-a858-4ebf6245845e.sql ====

CREATE OR REPLACE FUNCTION public.encrypt_sensitive_text(plain_text text, row_id uuid)
 RETURNS bytea
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  encryption_key TEXT;
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN RETURN NULL; END IF;
  SELECT key_value INTO encryption_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';
  RETURN extensions.pgp_sym_encrypt(
    plain_text,
    encode(extensions.digest(row_id::text || encryption_key, 'sha256'), 'hex')
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.decrypt_sensitive_text(encrypted_data bytea, row_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  encryption_key TEXT;
BEGIN
  IF encrypted_data IS NULL THEN RETURN NULL; END IF;
  SELECT key_value INTO encryption_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';
  IF encryption_key IS NOT NULL THEN
    BEGIN
      RETURN extensions.pgp_sym_decrypt(
        encrypted_data,
        encode(extensions.digest(row_id::text || encryption_key, 'sha256'), 'hex')
      );
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;
  BEGIN
    RETURN extensions.pgp_sym_decrypt(
      encrypted_data,
      encode(extensions.digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Decryption failed: unable to decrypt with available keys';
  END;
END;
$function$;

-- ==== FILE: 20260701135051_2fca35b2-0c16-4023-8329-b1b8252c94e9.sql ====
DROP POLICY IF EXISTS "Internal users can update tenant companies" ON public.companies;

CREATE POLICY "Internal users can update tenant companies"
ON public.companies
FOR UPDATE
USING (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = public.get_user_tenant_id(auth.uid())))
    AND (
      public.is_responsible_for_company(auth.uid(), id)
      OR public.user_has_department(auth.uid(), 'fiscal'::department_type)
      OR public.user_has_department(auth.uid(), 'contabil'::department_type)
    )
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
  OR (
    public.is_internal_user(auth.uid())
    AND ((tenant_id IS NULL) OR (tenant_id = public.get_user_tenant_id(auth.uid())))
    AND (
      public.is_responsible_for_company(auth.uid(), id)
      OR public.user_has_department(auth.uid(), 'fiscal'::department_type)
      OR public.user_has_department(auth.uid(), 'contabil'::department_type)
    )
  )
);
-- ==== FILE: 20260701150709_579d0875-409f-4e6c-9cb9-cb4ce73f9599.sql ====

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS spedy_company_api_key_encrypted BYTEA;

CREATE OR REPLACE FUNCTION public.set_company_spedy_company_api_key(p_company_id uuid, p_api_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  UPDATE public.companies
     SET spedy_company_api_key_encrypted = CASE
           WHEN p_api_key IS NULL OR p_api_key = '' THEN NULL
           ELSE public.encrypt_sensitive_text(p_api_key, p_company_id)
         END,
         updated_at = now()
   WHERE id = p_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_company_spedy_company_api_key(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_enc BYTEA;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.can_manage_company_fiscal(auth.uid(), p_company_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT spedy_company_api_key_encrypted INTO v_enc FROM public.companies WHERE id = p_company_id;
  IF v_enc IS NULL THEN RETURN NULL; END IF;
  RETURN public.decrypt_sensitive_text(v_enc, p_company_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_company_spedy_company_api_key(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_company_spedy_company_api_key(uuid) TO authenticated, service_role;

-- ==== FILE: 20260701172316_5b87a3c1-4a1e-4f96-bb31-fe2522043e89.sql ====

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS modalidade_bc_icms integer DEFAULT 3,
  ADD COLUMN IF NOT EXISTS reducao_bc_icms numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cst_icms_st text,
  ADD COLUMN IF NOT EXISTS modalidade_bc_icms_st integer DEFAULT 4,
  ADD COLUMN IF NOT EXISTS mva_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reducao_bc_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS aliquota_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS percentual_fcp numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS percentual_fcp_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pis_bc_modalidade integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cofins_bc_modalidade integer DEFAULT 0;

-- ==== FILE: 20260703005714_ca577e8b-eafe-4469-8f75-fdb711806e10.sql ====
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS tipo_base_icms TEXT NOT NULL DEFAULT 'integral';
COMMENT ON COLUMN public.products.tipo_base_icms IS 'integral | reduzida | isenta | nao_tributada | st';
-- ==== FILE: 20260703014518_c5cce435-8882-4301-9e0a-e4a28eb1def8.sql ====
ALTER TABLE public.pdv_customers
  ADD COLUMN IF NOT EXISTS inscricao_estadual TEXT,
  ADD COLUMN IF NOT EXISTS indicador_ie TEXT NOT NULL DEFAULT '9';
COMMENT ON COLUMN public.pdv_customers.indicador_ie IS '1=Contribuinte ICMS, 2=Isento, 9=Não contribuinte';
-- ==== FILE: 20260703112804_fb5bcd0c-bfce-4b09-8d69-4439f8442227.sql ====

ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS cancel_justification TEXT,
  ADD COLUMN IF NOT EXISTS cancel_protocol TEXT,
  ADD COLUMN IF NOT EXISTS canceled_by UUID REFERENCES auth.users(id);

-- ==== FILE: 20260703191919_b5902056-a20c-4aaf-8d02-746c1bc5ddda.sql ====

CREATE TABLE public.food_stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT,
  logo_url TEXT,
  capa_url TEXT,
  cor_primaria TEXT DEFAULT '#EA1D2C',
  tempo_preparo_min INTEGER DEFAULT 30,
  pedido_minimo NUMERIC(10,2) DEFAULT 0,
  aceita_retirada BOOLEAN DEFAULT TRUE,
  aceita_delivery BOOLEAN DEFAULT TRUE,
  regra_entrega TEXT DEFAULT 'bairro' CHECK (regra_entrega IN ('bairro','raio')),
  raio_km NUMERIC(6,2),
  taxa_por_km NUMERIC(10,2),
  horarios JSONB DEFAULT '{}'::jsonb,
  pagamentos_aceitos TEXT[] DEFAULT ARRAY['dinheiro','pix','cartao_maquininha'],
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id)
);
GRANT SELECT ON public.food_stores TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_stores TO authenticated;
GRANT ALL ON public.food_stores TO service_role;
ALTER TABLE public.food_stores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_stores public read" ON public.food_stores FOR SELECT USING (ativo = true);
CREATE POLICY "food_stores members manage" ON public.food_stores FOR ALL TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id))
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TABLE public.food_delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  bairro TEXT NOT NULL,
  taxa NUMERIC(10,2) NOT NULL DEFAULT 0,
  tempo_min INTEGER DEFAULT 30,
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_delivery_zones TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_delivery_zones TO authenticated;
GRANT ALL ON public.food_delivery_zones TO service_role;
ALTER TABLE public.food_delivery_zones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_zones public read" ON public.food_delivery_zones FOR SELECT USING (ativo = true);
CREATE POLICY "food_zones members manage" ON public.food_delivery_zones FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_categorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  ordem INTEGER DEFAULT 0,
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_categorias TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_categorias TO authenticated;
GRANT ALL ON public.food_categorias TO service_role;
ALTER TABLE public.food_categorias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_cat public read" ON public.food_categorias FOR SELECT USING (ativo = true);
CREATE POLICY "food_cat members manage" ON public.food_categorias FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_addon_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'multiplo' CHECK (tipo IN ('unico','multiplo')),
  min INTEGER DEFAULT 0,
  max INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_addon_groups TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_addon_groups TO authenticated;
GRANT ALL ON public.food_addon_groups TO service_role;
ALTER TABLE public.food_addon_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_grp public read" ON public.food_addon_groups FOR SELECT USING (true);
CREATE POLICY "food_grp members manage" ON public.food_addon_groups FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_addon_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.food_addon_groups(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  preco_extra NUMERIC(10,2) DEFAULT 0,
  ordem INTEGER DEFAULT 0,
  ativo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.food_addon_options TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_addon_options TO authenticated;
GRANT ALL ON public.food_addon_options TO service_role;
ALTER TABLE public.food_addon_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_opt public read" ON public.food_addon_options FOR SELECT USING (ativo = true);
CREATE POLICY "food_opt members manage" ON public.food_addon_options FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_product_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES public.food_addon_groups(id) ON DELETE CASCADE,
  obrigatorio BOOLEAN DEFAULT FALSE,
  ordem INTEGER DEFAULT 0,
  UNIQUE(product_id, group_id)
);
GRANT SELECT ON public.food_product_addons TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_product_addons TO authenticated;
GRANT ALL ON public.food_product_addons TO service_role;
ALTER TABLE public.food_product_addons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_pa public read" ON public.food_product_addons FOR SELECT USING (true);
CREATE POLICY "food_pa members manage" ON public.food_product_addons FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.food_addon_groups g
    JOIN public.food_stores s ON s.id = g.store_id
    WHERE g.id = group_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS food_visivel BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS food_categoria_id UUID REFERENCES public.food_categorias(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS food_destaque BOOLEAN DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_products_food_categoria ON public.products(food_categoria_id) WHERE food_visivel = true;

CREATE TABLE public.food_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.food_stores(id) ON DELETE CASCADE,
  numero INTEGER NOT NULL DEFAULT 0,
  cliente_nome TEXT NOT NULL,
  cliente_telefone TEXT NOT NULL,
  modo TEXT NOT NULL CHECK (modo IN ('retirada','delivery')),
  endereco JSONB,
  taxa_entrega NUMERIC(10,2) DEFAULT 0,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  pagamento TEXT NOT NULL CHECK (pagamento IN ('dinheiro','pix','cartao_maquininha')),
  troco_para NUMERIC(10,2),
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'recebido'
    CHECK (status IN ('recebido','em_preparo','pronto','saiu_entrega','concluido','cancelado')),
  janela_retirada TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.food_orders TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_orders TO authenticated;
GRANT ALL ON public.food_orders TO service_role;
ALTER TABLE public.food_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_orders public insert" ON public.food_orders FOR INSERT WITH CHECK (true);
CREATE POLICY "food_orders public read by id" ON public.food_orders FOR SELECT USING (true);
CREATE POLICY "food_orders members update" ON public.food_orders FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));
CREATE POLICY "food_orders members delete" ON public.food_orders FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.food_stores s WHERE s.id = store_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE TABLE public.food_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.food_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  nome_snapshot TEXT NOT NULL,
  preco_unit NUMERIC(10,2) NOT NULL,
  qtd INTEGER NOT NULL DEFAULT 1,
  observacoes TEXT,
  addons JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.food_order_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_order_items TO authenticated;
GRANT ALL ON public.food_order_items TO service_role;
ALTER TABLE public.food_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "food_items public insert" ON public.food_order_items FOR INSERT WITH CHECK (true);
CREATE POLICY "food_items public read" ON public.food_order_items FOR SELECT USING (true);
CREATE POLICY "food_items members manage" ON public.food_order_items FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.food_orders o
    JOIN public.food_stores s ON s.id = o.store_id
    WHERE o.id = order_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.food_orders o
    JOIN public.food_stores s ON s.id = o.store_id
    WHERE o.id = order_id AND public.is_member_of_company_or_parent(auth.uid(), s.company_id)));

CREATE OR REPLACE FUNCTION public.food_orders_set_numero()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.numero IS NULL OR NEW.numero = 0 THEN
    SELECT COALESCE(MAX(numero),0) + 1 INTO NEW.numero
    FROM public.food_orders WHERE store_id = NEW.store_id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_food_orders_numero
BEFORE INSERT ON public.food_orders
FOR EACH ROW EXECUTE FUNCTION public.food_orders_set_numero();

CREATE OR REPLACE FUNCTION public.food_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_food_stores_updated BEFORE UPDATE ON public.food_stores
FOR EACH ROW EXECUTE FUNCTION public.food_touch_updated_at();
CREATE TRIGGER trg_food_orders_updated BEFORE UPDATE ON public.food_orders
FOR EACH ROW EXECUTE FUNCTION public.food_touch_updated_at();

ALTER PUBLICATION supabase_realtime ADD TABLE public.food_orders;

-- ==== FILE: 20260704164856_f5511084-53e2-49cb-b62b-5eaa3c724bdb.sql ====

CREATE TABLE IF NOT EXISTS public.site_submodule_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submodule_key text NOT NULL,
  ativo boolean NOT NULL DEFAULT false,
  slug text,
  identidade jsonb NOT NULL DEFAULT '{}'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  contato jsonb NOT NULL DEFAULT '{}'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, submodule_key)
);

CREATE INDEX IF NOT EXISTS idx_site_submodule_configs_company ON public.site_submodule_configs(company_id);
CREATE INDEX IF NOT EXISTS idx_site_submodule_configs_slug ON public.site_submodule_configs(submodule_key, slug) WHERE ativo = true;

GRANT SELECT ON public.site_submodule_configs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_submodule_configs TO authenticated;
GRANT ALL ON public.site_submodule_configs TO service_role;

ALTER TABLE public.site_submodule_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read active submodule configs"
  ON public.site_submodule_configs FOR SELECT
  TO anon, authenticated
  USING (ativo = true);

CREATE POLICY "Company members can read their configs"
  ON public.site_submodule_configs FOR SELECT
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can insert configs"
  ON public.site_submodule_configs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can update configs"
  ON public.site_submodule_configs FOR UPDATE
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id))
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE POLICY "Company members can delete configs"
  ON public.site_submodule_configs FOR DELETE
  TO authenticated
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id));

CREATE TRIGGER trg_site_submodule_configs_updated_at
  BEFORE UPDATE ON public.site_submodule_configs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==== FILE: 20260704171622_15f1a1e7-f8cb-4a5a-99fc-1fb51d5242dc.sql ====
DROP POLICY IF EXISTS "Public can view food products of active stores" ON public.products;
CREATE POLICY "Public can view food products of active stores"
ON public.products
FOR SELECT
USING (
  active = true
  AND food_visivel = true
  AND EXISTS (
    SELECT 1
    FROM public.food_stores fs
    WHERE fs.company_id = products.company_id
      AND fs.ativo = true
  )
);
-- ==== FILE: 20260704173755_03ff3b65-8665-4f1b-bb8f-eeb9e1c309c2.sql ====
GRANT SELECT ON public.product_categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_categories TO authenticated;
GRANT ALL ON public.product_categories TO service_role;
-- ==== FILE: 20260704184221_860b3ae0-03dd-42ac-9ace-f9574292e9d7.sql ====
ALTER TABLE public.food_orders ADD COLUMN IF NOT EXISTS comprovante_url text;
-- ==== FILE: 20260704184248_263e0aa0-aa91-4399-80f8-9f8515163ce9.sql ====

DROP POLICY IF EXISTS "food_comprovantes public upload" ON storage.objects;
CREATE POLICY "food_comprovantes public upload"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'food-comprovantes');

DROP POLICY IF EXISTS "food_comprovantes public read" ON storage.objects;
CREATE POLICY "food_comprovantes public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'food-comprovantes');

-- ==== FILE: 20260704190852_351c1040-ae70-4e63-a3bf-f1672a62ea83.sql ====
-- Permitir leitura autenticada dos comprovantes (bucket privado)
CREATE POLICY "food_comprovantes_authenticated_read"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'food-comprovantes');

-- Permitir upload público (cliente final sem login envia comprovante do PIX)
CREATE POLICY "food_comprovantes_public_insert"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'food-comprovantes');
-- ==== FILE: 20260704200224_358a3c43-7120-435f-a120-a2e15e946bf5.sql ====
ALTER TABLE public.food_stores ADD COLUMN IF NOT EXISTS whatsapp text;
-- ==== FILE: 20260704212938_d90cccc1-32d3-44ee-b52e-c33efe42fec8.sql ====
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS nfce_serie text DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfce_token_id text,
  ADD COLUMN IF NOT EXISTS nfce_csc text;
-- ==== FILE: 20260708174141_3c7bd28d-48de-40d7-8335-c1148dbe520e.sql ====
ALTER TABLE public.product_serial_numbers 
ADD COLUMN IF NOT EXISTS warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_serial_numbers_warehouse ON public.product_serial_numbers(warehouse_id);
-- ==== FILE: 20260710015346_042c549b-d723-496c-906e-f6517d76524a.sql ====

-- Routines system: templates (office-global) and company-scoped instances

-- 1. routine_templates
CREATE TABLE public.routine_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'geral',
  categoria TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_templates TO authenticated;
GRANT ALL ON public.routine_templates TO service_role;
ALTER TABLE public.routine_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal users manage routine templates" ON public.routine_templates
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 2. routine_template_subtasks
CREATE TABLE public.routine_template_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.routine_templates(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  obrigatoria BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_template_subtasks TO authenticated;
GRANT ALL ON public.routine_template_subtasks TO service_role;
ALTER TABLE public.routine_template_subtasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal users manage template subtasks" ON public.routine_template_subtasks
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- 3. company_routines
CREATE TABLE public.company_routines (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.routine_templates(id) ON DELETE SET NULL,
  tenant_id UUID,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'geral',
  categoria TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media',
  responsavel_user_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routines TO authenticated;
GRANT ALL ON public.company_routines TO service_role;
ALTER TABLE public.company_routines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access company routines" ON public.company_routines
  FOR ALL TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_responsible_for_company(auth.uid(), company_id)
    OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR public.is_responsible_for_company(auth.uid(), company_id)
  );

-- 4. company_routine_subtasks
CREATE TABLE public.company_routine_subtasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES public.company_routines(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  obrigatoria BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluida_em TIMESTAMPTZ,
  concluida_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routine_subtasks TO authenticated;
GRANT ALL ON public.company_routine_subtasks TO service_role;
ALTER TABLE public.company_routine_subtasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access routine subtasks via parent" ON public.company_routine_subtasks
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), cr.company_id)
    )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
    )
  ));

-- 5. company_routine_attachments
CREATE TABLE public.company_routine_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES public.company_routines(id) ON DELETE CASCADE,
  subtask_id UUID REFERENCES public.company_routine_subtasks(id) ON DELETE CASCADE,
  nome_arquivo TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_routine_attachments TO authenticated;
GRANT ALL ON public.company_routine_attachments TO service_role;
ALTER TABLE public.company_routine_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Access routine attachments via parent" ON public.company_routine_attachments
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
      OR public.is_member_of_company_or_parent(auth.uid(), cr.company_id)
    )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_routines cr
    WHERE cr.id = routine_id AND (
      public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
      OR public.is_responsible_for_company(auth.uid(), cr.company_id)
    )
  ));

-- updated_at triggers
CREATE TRIGGER trg_routine_templates_updated BEFORE UPDATE ON public.routine_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_routines_updated BEFORE UPDATE ON public.company_routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_routine_subtasks_updated BEFORE UPDATE ON public.company_routine_subtasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper to apply a template to a company (snapshot subtasks)
CREATE OR REPLACE FUNCTION public.apply_routine_template_to_company(_template_id UUID, _company_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_routine_id UUID;
  v_tpl RECORD;
BEGIN
  IF NOT (public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()) OR public.is_responsible_for_company(auth.uid(), _company_id)) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  SELECT * INTO v_tpl FROM public.routine_templates WHERE id = _template_id;
  IF v_tpl IS NULL THEN RAISE EXCEPTION 'Template not found'; END IF;

  INSERT INTO public.company_routines(company_id, template_id, tenant_id, nome, descricao, area, categoria, prioridade, created_by)
  VALUES (_company_id, _template_id, v_tpl.tenant_id, v_tpl.nome, v_tpl.descricao, v_tpl.area, v_tpl.categoria, v_tpl.prioridade, auth.uid())
  RETURNING id INTO v_routine_id;

  INSERT INTO public.company_routine_subtasks(routine_id, titulo, descricao, ordem, obrigatoria)
  SELECT v_routine_id, titulo, descricao, ordem, obrigatoria
  FROM public.routine_template_subtasks WHERE template_id = _template_id
  ORDER BY ordem;

  RETURN v_routine_id;
END;
$$;

-- ==== FILE: 20260713125604_ea3016f2-8e5e-4807-b559-d3088e685780.sql ====
CREATE OR REPLACE FUNCTION public.is_member_of_company_group(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH target_company AS (
    SELECT COALESCE(c.matriz_id, c.id) AS root_id
    FROM public.companies c
    WHERE c.id = _company_id
  )
  SELECT EXISTS (
    SELECT 1
    FROM target_company tc
    JOIN public.company_members cm
      ON cm.user_id = _user_id
     AND cm.status = 'ativo'
    JOIN public.companies member_company
      ON member_company.id = cm.company_id
    WHERE COALESCE(member_company.matriz_id, member_company.id) = tc.root_id
  ) OR EXISTS (
    SELECT 1
    FROM target_company tc
    JOIN public.profiles p
      ON p.id = _user_id
    JOIN public.companies profile_company
      ON profile_company.id = p.company_id
    WHERE COALESCE(profile_company.matriz_id, profile_company.id) = tc.root_id
  )
$$;

CREATE POLICY "Company group members can view shared warehouses"
ON public.warehouses
FOR SELECT
TO authenticated
USING (
  public.is_member_of_company_group(auth.uid(), company_id)
);
-- ==== FILE: 20260713162921_fb21d33e-7e13-417d-9f79-9b0935acfc5a.sql ====
CREATE POLICY "Company members can insert purchases"
ON public.purchases
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));
-- ==== FILE: 20260713165431_85fcea9e-488c-4eb0-a9f9-95ad12b8a92a.sql ====
-- Allow matrix/branch group members to create and maintain purchases generated for filial companies
DROP POLICY IF EXISTS "Company members can insert purchases" ON public.purchases;
CREATE POLICY "Company group members can insert purchases"
ON public.purchases
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can update purchases for receiving" ON public.purchases;
CREATE POLICY "Company group members can update purchases"
ON public.purchases
FOR UPDATE
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
)
WITH CHECK (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

DROP POLICY IF EXISTS "Company members can delete purchases" ON public.purchases;
CREATE POLICY "Company group members can delete purchases"
ON public.purchases
FOR DELETE
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

-- The analyzer inserts purchase items immediately after creating the purchase.
DROP POLICY IF EXISTS "Company group members can insert purchase items" ON public.purchase_items;
CREATE POLICY "Company group members can insert purchase items"
ON public.purchase_items
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);

-- The analyzer records an initial status history entry after saving items.
DROP POLICY IF EXISTS "Members can insert purchase status history" ON public.purchase_status_history;
CREATE POLICY "Company group members can insert purchase status history"
ON public.purchase_status_history
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);
-- ==== FILE: 20260713170041_598ebb5d-d95f-4fae-84b5-53bf091cb566.sql ====
-- The analyzer creates a purchase with .insert(...).select().single().
-- Returning the inserted row also requires a matching read policy.
DROP POLICY IF EXISTS "Company group members can view purchases" ON public.purchases;
CREATE POLICY "Company group members can view purchases"
ON public.purchases
FOR SELECT
TO authenticated
USING (
  public.can_access_company(auth.uid(), company_id)
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
  OR public.is_member_of_company_group(auth.uid(), company_id)
);

-- Keep related reads aligned with the same matrix/branch group logic.
DROP POLICY IF EXISTS "Company group members can view purchase items" ON public.purchase_items;
CREATE POLICY "Company group members can view purchase items"
ON public.purchase_items
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_items.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);

DROP POLICY IF EXISTS "Company group members can view purchase status history" ON public.purchase_status_history;
CREATE POLICY "Company group members can view purchase status history"
ON public.purchase_status_history
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.purchases p
    WHERE p.id = purchase_status_history.purchase_id
      AND (
        public.can_access_company(auth.uid(), p.company_id)
        OR public.is_member_of_company_or_parent(auth.uid(), p.company_id)
        OR public.is_member_of_company_group(auth.uid(), p.company_id)
      )
  )
);
-- ==== FILE: 20260713181454_e53c65d7-14da-4dfc-9313-4ec04b153ba8.sql ====
ALTER TABLE public.purchase_receiving
  ADD COLUMN IF NOT EXISTS estoque_confirmado boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS data_confirmacao_estoque timestamptz;

CREATE INDEX IF NOT EXISTS idx_purchase_receiving_pending_stock
  ON public.purchase_receiving (purchase_id)
  WHERE estoque_confirmado = false;
-- ==== FILE: 20260713183737_8bf346ca-03ab-48ad-9b9c-10c27c1cb47e.sql ====
DROP POLICY IF EXISTS "Users can insert receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can view receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can update receiving records for their companies" ON public.purchase_receiving;
DROP POLICY IF EXISTS "Users can delete receiving records for their companies" ON public.purchase_receiving;

CREATE POLICY "Company group members can insert receiving"
ON public.purchase_receiving FOR INSERT TO authenticated
WITH CHECK (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can view receiving"
ON public.purchase_receiving FOR SELECT TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can update receiving"
ON public.purchase_receiving FOR UPDATE TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);

CREATE POLICY "Company group members can delete receiving"
ON public.purchase_receiving FOR DELETE TO authenticated
USING (
  can_access_company(auth.uid(), company_id)
  OR is_member_of_company_or_parent(auth.uid(), company_id)
  OR is_member_of_company_group(auth.uid(), company_id)
);
-- ==== FILE: 20260713200442_00fd937b-9880-4c1b-8266-ce06f489ee57.sql ====

DROP POLICY IF EXISTS "Company members can update purchase items for receiving" ON public.purchase_items;
DROP POLICY IF EXISTS "Company members can delete purchase items" ON public.purchase_items;

CREATE POLICY "Company group members can update purchase items"
ON public.purchase_items
FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
));

CREATE POLICY "Company group members can delete purchase items"
ON public.purchase_items
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM purchases p
  WHERE p.id = purchase_items.purchase_id
    AND (can_access_company(auth.uid(), p.company_id)
         OR is_member_of_company_or_parent(auth.uid(), p.company_id)
         OR is_member_of_company_group(auth.uid(), p.company_id))
));

-- ==== FILE: 20260714025720_38c909ae-7fdd-48c9-b9b0-1a60c1ed59b8.sql ====
ALTER TABLE public.fiscal_invoices ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending'; ALTER TABLE public.fiscal_invoices ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
