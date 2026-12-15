
-- Logistics/delivery orders table tracking sales through fulfillment stages
CREATE TABLE public.delivery_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  
  -- Customer info
  cliente_nome TEXT NOT NULL,
  cliente_telefone TEXT,
  cliente_documento TEXT,
  
  -- Order details
  numero_pedido TEXT,
  valor_total NUMERIC NOT NULL DEFAULT 0,
  forma_pagamento TEXT NOT NULL DEFAULT 'avista',
  requer_analise_credito BOOLEAN NOT NULL DEFAULT false,
  
  -- Stage tracking
  status TEXT NOT NULL DEFAULT 'venda',
  -- Stages: venda -> comprovante -> analise_credito -> aprovado -> liberado -> retirado -> a_caminho -> entregue
  -- If not financing: venda -> comprovante -> liberado -> retirado -> a_caminho -> entregue
  
  -- Stage timestamps
  comprovante_at TIMESTAMPTZ,
  comprovante_url TEXT,
  comprovante_por UUID,
  
  analise_credito_status TEXT, -- 'aprovado', 'reprovado', 'pendente'
  analise_credito_at TIMESTAMPTZ,
  analise_credito_por UUID,
  analise_credito_observacao TEXT,
  
  liberado_at TIMESTAMPTZ,
  liberado_por UUID,
  
  retirado_at TIMESTAMPTZ,
  retirado_por UUID,
  retirado_responsavel TEXT,
  
  a_caminho_at TIMESTAMPTZ,
  entregador TEXT,
  
  entregue_at TIMESTAMPTZ,
  entregue_por UUID,
  recebido_por TEXT,
  
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- Enable RLS
ALTER TABLE public.delivery_orders ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view delivery orders of their company"
  ON public.delivery_orders FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can insert delivery orders for their company"
  ON public.delivery_orders FOR INSERT TO authenticated
  WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can update delivery orders of their company"
  ON public.delivery_orders FOR UPDATE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Users can delete delivery orders of their company"
  ON public.delivery_orders FOR DELETE TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

-- Trigger for updated_at
CREATE TRIGGER update_delivery_orders_updated_at
  BEFORE UPDATE ON public.delivery_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Index for performance
CREATE INDEX idx_delivery_orders_company_status ON public.delivery_orders(company_id, status);
CREATE INDEX idx_delivery_orders_sale ON public.delivery_orders(sale_id);
