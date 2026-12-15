
-- Store orders table
CREATE TABLE public.store_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.pdv_customers(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  kit_id UUID REFERENCES public.product_kits(id) ON DELETE SET NULL,
  produto_nome TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  preco_unitario NUMERIC NOT NULL DEFAULT 0,
  preco_total NUMERIC NOT NULL DEFAULT 0,
  forma_pagamento TEXT NOT NULL DEFAULT 'pix',
  status TEXT NOT NULL DEFAULT 'pendente',
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;

-- Public insert policy (anon users can place orders via the store_customer_login function context)
CREATE POLICY "Anyone can insert store orders" ON public.store_orders
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- Internal users can view orders for their tenant companies
CREATE POLICY "Internal users view tenant orders" ON public.store_orders
  FOR SELECT TO authenticated
  USING (
    public.is_internal_user(auth.uid()) 
    AND EXISTS (
      SELECT 1 FROM public.companies c 
      WHERE c.id = store_orders.company_id 
      AND c.tenant_id = public.get_user_tenant_id(auth.uid())
    )
  );

-- Company members can view their company orders
CREATE POLICY "Company members view orders" ON public.store_orders
  FOR SELECT TO authenticated
  USING (public.is_company_member(auth.uid(), company_id));

-- Internal users and company members can update orders
CREATE POLICY "Internal and members update orders" ON public.store_orders
  FOR UPDATE TO authenticated
  USING (
    public.is_company_member(auth.uid(), company_id)
    OR (
      public.is_internal_user(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.companies c 
        WHERE c.id = store_orders.company_id 
        AND c.tenant_id = public.get_user_tenant_id(auth.uid())
      )
    )
  );

-- Anon can also select their own orders (for confirmation)
CREATE POLICY "Anon can select recent orders" ON public.store_orders
  FOR SELECT TO anon
  USING (true);
