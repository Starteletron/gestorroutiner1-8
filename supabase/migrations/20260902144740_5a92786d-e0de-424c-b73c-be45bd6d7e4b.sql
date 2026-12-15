
-- ============ stock_locations ============
CREATE TABLE public.stock_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  codigo text NOT NULL,
  barcode text,
  zona text,
  corredor text,
  prateleira text,
  nivel text,
  lado text,
  capacidade numeric,
  descricao text,
  ativo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, codigo)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_locations TO authenticated;
GRANT ALL ON public.stock_locations TO service_role;
ALTER TABLE public.stock_locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stock_locations_select" ON public.stock_locations
  FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "stock_locations_insert" ON public.stock_locations
  FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "stock_locations_update" ON public.stock_locations
  FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "stock_locations_delete" ON public.stock_locations
  FOR DELETE TO authenticated USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_stock_locations_updated_at BEFORE UPDATE ON public.stock_locations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_stock_locations_company ON public.stock_locations(company_id);
CREATE INDEX idx_stock_locations_warehouse ON public.stock_locations(warehouse_id);

-- ============ receiving_labels ============
CREATE TABLE public.receiving_labels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  codigo text NOT NULL,
  purchase_id uuid REFERENCES public.purchases(id) ON DELETE SET NULL,
  purchase_item_id uuid REFERENCES public.purchase_items(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text,
  product_sku text,
  fornecedor text,
  quantidade numeric NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pendente',
  origem text NOT NULL DEFAULT 'nota',
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  suggested_location_id uuid REFERENCES public.stock_locations(id) ON DELETE SET NULL,
  location_id uuid REFERENCES public.stock_locations(id) ON DELETE SET NULL,
  serial_number text,
  observacoes text,
  cancelled_reason text,
  created_by uuid,
  received_by uuid,
  received_at timestamptz,
  stored_by uuid,
  stored_at timestamptz,
  cancelled_by uuid,
  cancelled_at timestamptz,
  printed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, codigo)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.receiving_labels TO authenticated;
GRANT ALL ON public.receiving_labels TO service_role;
ALTER TABLE public.receiving_labels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "receiving_labels_select" ON public.receiving_labels
  FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "receiving_labels_insert" ON public.receiving_labels
  FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "receiving_labels_update" ON public.receiving_labels
  FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id))
  WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "receiving_labels_delete" ON public.receiving_labels
  FOR DELETE TO authenticated USING (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_receiving_labels_updated_at BEFORE UPDATE ON public.receiving_labels
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_receiving_labels_company_status ON public.receiving_labels(company_id, status);
CREATE INDEX idx_receiving_labels_purchase ON public.receiving_labels(purchase_id);
CREATE INDEX idx_receiving_labels_product ON public.receiving_labels(product_id);

-- ============ receiving_label_events ============
CREATE TABLE public.receiving_label_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  label_id uuid REFERENCES public.receiving_labels(id) ON DELETE CASCADE,
  codigo_lido text,
  tipo text NOT NULL,
  resultado text NOT NULL DEFAULT 'ok',
  mensagem text,
  location_id uuid REFERENCES public.stock_locations(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.receiving_label_events TO authenticated;
GRANT ALL ON public.receiving_label_events TO service_role;
ALTER TABLE public.receiving_label_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "receiving_label_events_select" ON public.receiving_label_events
  FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "receiving_label_events_insert" ON public.receiving_label_events
  FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE INDEX idx_receiving_label_events_label ON public.receiving_label_events(label_id);
CREATE INDEX idx_receiving_label_events_company ON public.receiving_label_events(company_id, created_at DESC);
