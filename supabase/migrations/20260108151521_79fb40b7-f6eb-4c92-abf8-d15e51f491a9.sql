-- Tabela de Produtos
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sku TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  description TEXT,
  unit TEXT DEFAULT 'un',
  price DECIMAL(15, 2) NOT NULL DEFAULT 0,
  cost DECIMAL(15, 2) DEFAULT 0,
  stock_quantity DECIMAL(15, 3) DEFAULT 0,
  min_stock DECIMAL(15, 3) DEFAULT 0,
  is_service BOOLEAN DEFAULT false,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices para produtos
CREATE INDEX idx_products_company ON public.products(company_id);
CREATE INDEX idx_products_barcode ON public.products(barcode);
CREATE INDEX idx_products_sku ON public.products(sku);

-- Tabela de Movimentações de Estoque
CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('entrada', 'saida', 'ajuste', 'venda', 'compra')),
  quantity DECIMAL(15, 3) NOT NULL,
  unit_cost DECIMAL(15, 2),
  notes TEXT,
  reference_id UUID,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_stock_movements_product ON public.stock_movements(product_id);
CREATE INDEX idx_stock_movements_company ON public.stock_movements(company_id);

-- Tabela de Vendas
CREATE TABLE public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_number SERIAL,
  customer_name TEXT,
  customer_document TEXT,
  subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
  discount DECIMAL(15, 2) DEFAULT 0,
  total DECIMAL(15, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('dinheiro', 'pix', 'cartao_debito', 'cartao_credito', 'outros')),
  status TEXT DEFAULT 'concluida' CHECK (status IN ('concluida', 'cancelada')),
  notes TEXT,
  sold_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sales_company ON public.sales(company_id);

-- Tabela de Itens da Venda
CREATE TABLE public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  product_name TEXT NOT NULL,
  quantity DECIMAL(15, 3) NOT NULL,
  unit_price DECIMAL(15, 2) NOT NULL,
  discount DECIMAL(15, 2) DEFAULT 0,
  total DECIMAL(15, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sale_items_sale ON public.sale_items(sale_id);

-- Tabela de Compras (entrada de estoque)
CREATE TABLE public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier_name TEXT,
  invoice_number TEXT,
  total DECIMAL(15, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  purchased_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_purchases_company ON public.purchases(company_id);

-- Tabela de Itens da Compra
CREATE TABLE public.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  product_name TEXT NOT NULL,
  quantity DECIMAL(15, 3) NOT NULL,
  unit_cost DECIMAL(15, 2) NOT NULL,
  total DECIMAL(15, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_purchase_items_purchase ON public.purchase_items(purchase_id);

-- RLS para Products
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view products of their company"
ON public.products FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR 
  company_id IN (
    SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage products"
ON public.products FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all products"
ON public.products FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Stock Movements
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view stock movements of their company"
ON public.stock_movements FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage stock movements"
ON public.stock_movements FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all stock movements"
ON public.stock_movements FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Sales
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view sales of their company"
ON public.sales FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Client users can insert sales"
ON public.sales FOR INSERT
WITH CHECK (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND (
    has_role(auth.uid(), 'cliente_admin') OR
    has_role(auth.uid(), 'cliente_pdv')
  )
);

CREATE POLICY "Cliente admin can manage all sales"
ON public.sales FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all sales"
ON public.sales FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Sale Items
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view sale items of their company sales"
ON public.sale_items FOR SELECT
USING (
  sale_id IN (
    SELECT id FROM public.sales WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Client users can insert sale items"
ON public.sale_items FOR INSERT
WITH CHECK (
  sale_id IN (
    SELECT id FROM public.sales WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  )
);

CREATE POLICY "Admins can manage all sale items"
ON public.sale_items FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Purchases
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view purchases of their company"
ON public.purchases FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage purchases"
ON public.purchases FOR ALL
USING (
  company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all purchases"
ON public.purchases FOR ALL
USING (is_admin(auth.uid()));

-- RLS para Purchase Items
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view purchase items of their company"
ON public.purchase_items FOR SELECT
USING (
  purchase_id IN (
    SELECT id FROM public.purchases WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  ) OR
  is_internal_user(auth.uid()) OR
  is_admin(auth.uid())
);

CREATE POLICY "Cliente admin can manage purchase items"
ON public.purchase_items FOR ALL
USING (
  purchase_id IN (
    SELECT id FROM public.purchases WHERE company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  ) AND
  has_role(auth.uid(), 'cliente_admin')
);

CREATE POLICY "Admins can manage all purchase items"
ON public.purchase_items FOR ALL
USING (is_admin(auth.uid()));

-- Trigger para atualizar estoque após movimentação
CREATE OR REPLACE FUNCTION public.update_product_stock()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type IN ('entrada', 'compra', 'ajuste') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    ELSIF NEW.type IN ('saida', 'venda') OR (NEW.type = 'ajuste' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_update_stock
AFTER INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.update_product_stock();

-- Trigger para atualizar updated_at
CREATE TRIGGER update_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_updated_at
BEFORE UPDATE ON public.sales
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_purchases_updated_at
BEFORE UPDATE ON public.purchases
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();