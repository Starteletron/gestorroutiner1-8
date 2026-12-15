-- Sequence helper: per-company numbering for warehouse orders
CREATE TABLE IF NOT EXISTS public.warehouse_order_sequences (
  company_id UUID NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('venda','pos_venda')),
  last_number INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, tipo)
);
ALTER TABLE public.warehouse_order_sequences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Sequences readable by company members"
  ON public.warehouse_order_sequences FOR SELECT
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- Warehouse orders (vendas e pos-venda saindo do estoque)
CREATE TABLE IF NOT EXISTS public.warehouse_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  customer_id UUID REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
  customer_name TEXT,
  tipo TEXT NOT NULL DEFAULT 'venda' CHECK (tipo IN ('venda','pos_venda')),
  motivo TEXT, -- garantia, troca, reposicao (apenas pos_venda)
  order_number TEXT NOT NULL, -- V001 / P001
  status TEXT NOT NULL DEFAULT 'em_selecao' CHECK (status IN ('em_selecao','reservado','validado','reprovado','entregue','cancelado')),
  comentario TEXT,
  pdf_url TEXT,
  termo_assinado_url TEXT,
  foto_entrega_url TEXT,
  responsavel_id UUID,
  responsavel_nome TEXT,
  destino TEXT,
  observacao_saida TEXT,
  fotos_saida TEXT[] DEFAULT ARRAY[]::TEXT[],
  validated_at TIMESTAMPTZ,
  validated_by UUID,
  delivered_at TIMESTAMPTZ,
  delivered_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouse_orders_company ON public.warehouse_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_orders_number ON public.warehouse_orders(company_id, order_number);
CREATE INDEX IF NOT EXISTS idx_warehouse_orders_customer ON public.warehouse_orders(customer_id);

ALTER TABLE public.warehouse_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view warehouse orders"
  ON public.warehouse_orders FOR SELECT
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can insert warehouse orders"
  ON public.warehouse_orders FOR INSERT
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can update warehouse orders"
  ON public.warehouse_orders FOR UPDATE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can delete warehouse orders"
  ON public.warehouse_orders FOR DELETE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

CREATE TRIGGER trg_warehouse_orders_updated
  BEFORE UPDATE ON public.warehouse_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Items
CREATE TABLE IF NOT EXISTS public.warehouse_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.warehouse_orders(id) ON DELETE CASCADE,
  product_id UUID,
  product_name TEXT NOT NULL,
  product_sku TEXT,
  quantity INTEGER NOT NULL DEFAULT 1,
  comentario TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouse_order_items_order ON public.warehouse_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_order_items_product ON public.warehouse_order_items(product_id);

ALTER TABLE public.warehouse_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Items follow order access"
  ON public.warehouse_order_items FOR ALL
  USING (EXISTS (SELECT 1 FROM public.warehouse_orders o WHERE o.id = order_id AND (public.is_member_of_company_or_parent(auth.uid(), o.company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.warehouse_orders o WHERE o.id = order_id AND (public.is_member_of_company_or_parent(auth.uid(), o.company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()))));

-- Baixas diretas (sem pedido)
CREATE TABLE IF NOT EXISTS public.warehouse_writeoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  writeoff_number TEXT NOT NULL, -- B001
  product_id UUID,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  tipo TEXT NOT NULL CHECK (tipo IN ('perda','dano','uso_interno','ajuste','outro')),
  observacao TEXT NOT NULL,
  fotos TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warehouse_writeoffs_company ON public.warehouse_writeoffs(company_id);

ALTER TABLE public.warehouse_writeoffs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view writeoffs"
  ON public.warehouse_writeoffs FOR SELECT
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can insert writeoffs"
  ON public.warehouse_writeoffs FOR INSERT
  WITH CHECK (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can update writeoffs"
  ON public.warehouse_writeoffs FOR UPDATE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Members can delete writeoffs"
  ON public.warehouse_writeoffs FOR DELETE
  USING (public.is_member_of_company_or_parent(auth.uid(), company_id) OR public.is_admin(auth.uid()) OR public.is_internal_user(auth.uid()));

-- Sequence allocator (V001 / P001 / B001)
CREATE OR REPLACE FUNCTION public.next_warehouse_order_number(p_company_id UUID, p_tipo TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_next INTEGER;
  v_prefix TEXT;
BEGIN
  IF p_tipo NOT IN ('venda','pos_venda','baixa') THEN
    RAISE EXCEPTION 'Invalid tipo';
  END IF;

  v_prefix := CASE p_tipo
    WHEN 'venda' THEN 'V'
    WHEN 'pos_venda' THEN 'P'
    WHEN 'baixa' THEN 'B'
  END;

  INSERT INTO public.warehouse_order_sequences (company_id, tipo, last_number)
  VALUES (p_company_id, p_tipo, 1)
  ON CONFLICT (company_id, tipo)
  DO UPDATE SET last_number = warehouse_order_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN v_prefix || LPAD(v_next::text, 3, '0');
END;
$$;

-- Trigger para baixar estoque quando pedido for entregue
CREATE OR REPLACE FUNCTION public.warehouse_order_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'entregue' AND (OLD.status IS NULL OR OLD.status <> 'entregue') THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
    SELECT NEW.company_id, i.product_id, 'saida', i.quantity, NEW.id, NEW.delivered_by,
           'Saída automática - Pedido ' || NEW.order_number
    FROM public.warehouse_order_items i
    WHERE i.order_id = NEW.id AND i.product_id IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_warehouse_order_stock
  AFTER UPDATE ON public.warehouse_orders
  FOR EACH ROW EXECUTE FUNCTION public.warehouse_order_stock_movement();

-- Trigger para baixa direta atualizar estoque
CREATE OR REPLACE FUNCTION public.warehouse_writeoff_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.product_id IS NOT NULL THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
    VALUES (NEW.company_id, NEW.product_id, 'saida', NEW.quantity, NEW.id, NEW.created_by,
            'Baixa direta ' || NEW.writeoff_number || ' (' || NEW.tipo || '): ' || NEW.observacao);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_warehouse_writeoff_stock
  AFTER INSERT ON public.warehouse_writeoffs
  FOR EACH ROW EXECUTE FUNCTION public.warehouse_writeoff_stock_movement();