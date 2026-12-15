-- =============================================
-- GERENCIADOR DE CERTIFICADOS DIGITAIS
-- =============================================

-- Estoque de certificados (tipos disponíveis para venda)
CREATE TABLE public.certificate_stock (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL, -- 'A1_PF', 'A1_PJ', 'A3_PF', 'A3_PJ', etc.
  descricao TEXT,
  preco_venda NUMERIC NOT NULL DEFAULT 0,
  preco_custo NUMERIC DEFAULT 0,
  quantidade_disponivel INTEGER NOT NULL DEFAULT 0,
  quantidade_minima INTEGER DEFAULT 5,
  fornecedor TEXT,
  validade_meses INTEGER DEFAULT 12,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Vendas de certificados
CREATE TABLE public.certificate_sales (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stock_id UUID REFERENCES public.certificate_stock(id),
  company_id UUID REFERENCES public.companies(id),
  cliente_nome TEXT NOT NULL,
  cliente_documento TEXT, -- CPF ou CNPJ
  tipo_certificado TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  valor_unitario NUMERIC NOT NULL,
  valor_total NUMERIC NOT NULL,
  data_venda TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  data_emissao DATE,
  data_validade DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, emitido, cancelado
  forma_pagamento TEXT,
  observacao TEXT,
  vendido_por UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Movimentações de estoque de certificados
CREATE TABLE public.certificate_stock_movements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stock_id UUID NOT NULL REFERENCES public.certificate_stock(id),
  tipo TEXT NOT NULL, -- 'entrada', 'saida', 'ajuste'
  quantidade INTEGER NOT NULL,
  motivo TEXT,
  sale_id UUID REFERENCES public.certificate_sales(id),
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- =============================================
-- FINANCEIRO DA CONTABILIDADE (ADMIN ONLY)
-- =============================================

-- Receitas da contabilidade
CREATE TABLE public.accounting_income (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id), -- cliente associado (opcional)
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL, -- 'honorarios', 'certificado', 'consultoria', 'outros'
  valor NUMERIC NOT NULL,
  data_vencimento DATE NOT NULL,
  data_recebimento DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, recebido, atrasado, cancelado
  forma_pagamento TEXT,
  referencia TEXT, -- ex: "01/2026" para mensalidade
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Despesas da contabilidade
CREATE TABLE public.accounting_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL, -- 'aluguel', 'salarios', 'software', 'impostos', 'marketing', 'outros'
  valor NUMERIC NOT NULL,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, pago, atrasado, cancelado
  forma_pagamento TEXT,
  fornecedor TEXT,
  recorrente BOOLEAN DEFAULT false,
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Contas a receber (controle de clientes devedores)
CREATE TABLE public.accounting_receivables (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id),
  valor_devido NUMERIC NOT NULL DEFAULT 0,
  valor_pago NUMERIC NOT NULL DEFAULT 0,
  meses_atrasados INTEGER DEFAULT 0,
  ultima_cobranca DATE,
  proxima_cobranca DATE,
  status TEXT NOT NULL DEFAULT 'em_dia', -- em_dia, atrasado, inadimplente, negociando
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.certificate_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_income ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_receivables ENABLE ROW LEVEL SECURITY;

-- RLS Policies - Certificate Stock (Admin only)
CREATE POLICY "Admins can manage certificate_stock"
ON public.certificate_stock FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Certificate Sales (Admin only)
CREATE POLICY "Admins can manage certificate_sales"
ON public.certificate_sales FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Certificate Stock Movements (Admin only)
CREATE POLICY "Admins can manage certificate_stock_movements"
ON public.certificate_stock_movements FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Accounting Income (Admin only)
CREATE POLICY "Admins can manage accounting_income"
ON public.accounting_income FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Accounting Expenses (Admin only)
CREATE POLICY "Admins can manage accounting_expenses"
ON public.accounting_expenses FOR ALL USING (is_admin(auth.uid()));

-- RLS Policies - Accounting Receivables (Admin only)
CREATE POLICY "Admins can manage accounting_receivables"
ON public.accounting_receivables FOR ALL USING (is_admin(auth.uid()));

-- Triggers for updated_at
CREATE TRIGGER update_certificate_stock_updated_at
  BEFORE UPDATE ON public.certificate_stock
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_certificate_sales_updated_at
  BEFORE UPDATE ON public.certificate_sales
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounting_income_updated_at
  BEFORE UPDATE ON public.accounting_income
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounting_expenses_updated_at
  BEFORE UPDATE ON public.accounting_expenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounting_receivables_updated_at
  BEFORE UPDATE ON public.accounting_receivables
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger para atualizar estoque quando vender certificado
CREATE OR REPLACE FUNCTION public.update_certificate_stock_on_sale()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.stock_id IS NOT NULL THEN
    -- Reduz estoque
    UPDATE public.certificate_stock 
    SET quantidade_disponivel = quantidade_disponivel - NEW.quantidade,
        updated_at = now()
    WHERE id = NEW.stock_id;
    
    -- Registra movimentação
    INSERT INTO public.certificate_stock_movements (stock_id, tipo, quantidade, motivo, sale_id)
    VALUES (NEW.stock_id, 'saida', NEW.quantidade, 'Venda de certificado', NEW.id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER update_stock_on_certificate_sale
  AFTER INSERT ON public.certificate_sales
  FOR EACH ROW EXECUTE FUNCTION public.update_certificate_stock_on_sale();