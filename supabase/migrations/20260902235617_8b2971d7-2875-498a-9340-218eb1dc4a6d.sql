-- ============ LAVA-JATO ============

CREATE TABLE public.lavajato_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  customer_id uuid,
  placa text NOT NULL,
  marca text,
  modelo text,
  cor text,
  ano integer,
  tipo text NOT NULL DEFAULT 'carro',
  responsavel text,
  telefone text,
  observacoes text,
  contract_id uuid,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX lavajato_vehicles_company_placa_idx ON public.lavajato_vehicles (company_id, upper(replace(placa, '-', '')));

CREATE TABLE public.lavajato_drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  nome text NOT NULL,
  cpf text,
  telefone text,
  cnh text,
  categoria_cnh text,
  validade_cnh date,
  ativo boolean NOT NULL DEFAULT true,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.lavajato_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  nome text NOT NULL,
  descricao text,
  preco numeric NOT NULL DEFAULT 0,
  tempo_estimado_min integer,
  product_id uuid,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.lavajato_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  nome text NOT NULL,
  descricao text,
  preco numeric NOT NULL DEFAULT 0,
  product_id uuid,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.lavajato_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  numero integer NOT NULL,
  vehicle_id uuid REFERENCES public.lavajato_vehicles(id) ON DELETE SET NULL,
  customer_id uuid,
  cliente_nome text,
  placa text,
  driver_id uuid REFERENCES public.lavajato_drivers(id) ON DELETE SET NULL,
  contract_id uuid,
  status text NOT NULL DEFAULT 'aguardando',
  entrada_at timestamptz NOT NULL DEFAULT now(),
  inicio_at timestamptz,
  fim_at timestamptz,
  saida_at timestamptz,
  pausa_at timestamptz,
  tempo_pausa_seg integer NOT NULL DEFAULT 0,
  quilometragem integer,
  combustivel text,
  observacoes text,
  desconto_tipo text NOT NULL DEFAULT 'valor',
  desconto_valor numeric NOT NULL DEFAULT 0,
  subtotal numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  forma_pagamento text,
  pago boolean NOT NULL DEFAULT false,
  sale_id uuid,
  cancelado_motivo text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX lavajato_orders_company_numero_idx ON public.lavajato_orders (company_id, numero);
CREATE INDEX lavajato_orders_status_idx ON public.lavajato_orders (company_id, status);

CREATE TABLE public.lavajato_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.lavajato_orders(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  tipo text NOT NULL DEFAULT 'servico',
  service_id uuid,
  addon_id uuid,
  product_id uuid,
  nome text NOT NULL,
  quantidade numeric NOT NULL DEFAULT 1,
  preco_unitario numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lavajato_order_items_order_idx ON public.lavajato_order_items (order_id);

CREATE TABLE public.lavajato_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.lavajato_orders(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  tipo text NOT NULL,
  descricao text,
  valor_anterior text,
  valor_novo text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lavajato_order_events_order_idx ON public.lavajato_order_events (order_id);

-- GRANTS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_vehicles TO authenticated;
GRANT ALL ON public.lavajato_vehicles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_drivers TO authenticated;
GRANT ALL ON public.lavajato_drivers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_services TO authenticated;
GRANT ALL ON public.lavajato_services TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_addons TO authenticated;
GRANT ALL ON public.lavajato_addons TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_orders TO authenticated;
GRANT ALL ON public.lavajato_orders TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_order_items TO authenticated;
GRANT ALL ON public.lavajato_order_items TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lavajato_order_events TO authenticated;
GRANT ALL ON public.lavajato_order_events TO service_role;

-- RLS
ALTER TABLE public.lavajato_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lavajato_drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lavajato_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lavajato_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lavajato_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lavajato_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lavajato_order_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lavajato_vehicles_access" ON public.lavajato_vehicles FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "lavajato_drivers_access" ON public.lavajato_drivers FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "lavajato_services_access" ON public.lavajato_services FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "lavajato_addons_access" ON public.lavajato_addons FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "lavajato_orders_access" ON public.lavajato_orders FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "lavajato_order_items_access" ON public.lavajato_order_items FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "lavajato_order_events_access" ON public.lavajato_order_events FOR ALL TO authenticated
  USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));

-- Numeração sequencial por empresa
CREATE OR REPLACE FUNCTION public.lavajato_set_order_numero()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.numero IS NULL OR NEW.numero = 0 THEN
    SELECT COALESCE(MAX(numero), 0) + 1 INTO NEW.numero
    FROM public.lavajato_orders WHERE company_id = NEW.company_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER lavajato_orders_numero
BEFORE INSERT ON public.lavajato_orders
FOR EACH ROW EXECUTE FUNCTION public.lavajato_set_order_numero();

ALTER TABLE public.lavajato_orders ALTER COLUMN numero DROP NOT NULL;

CREATE TRIGGER lavajato_vehicles_updated_at BEFORE UPDATE ON public.lavajato_vehicles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER lavajato_drivers_updated_at BEFORE UPDATE ON public.lavajato_drivers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER lavajato_services_updated_at BEFORE UPDATE ON public.lavajato_services FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER lavajato_addons_updated_at BEFORE UPDATE ON public.lavajato_addons FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER lavajato_orders_updated_at BEFORE UPDATE ON public.lavajato_orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Realtime
ALTER TABLE public.lavajato_orders REPLICA IDENTITY FULL;
ALTER TABLE public.lavajato_order_items REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.lavajato_orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.lavajato_order_items;