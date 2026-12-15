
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
