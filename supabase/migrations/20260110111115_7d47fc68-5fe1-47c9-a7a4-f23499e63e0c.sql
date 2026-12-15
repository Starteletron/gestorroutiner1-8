-- Tabela de Filiais/Lojas
CREATE TABLE public.pdv_branches (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  codigo VARCHAR(50),
  endereco_rua VARCHAR(255),
  endereco_numero VARCHAR(20),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf VARCHAR(2),
  endereco_cep VARCHAR(10),
  telefone VARCHAR(20),
  email VARCHAR(255),
  responsavel_nome VARCHAR(255),
  estoque_proprio BOOLEAN DEFAULT true,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Vendedores
CREATE TABLE public.pdv_salespeople (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.pdv_branches(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  nome VARCHAR(255) NOT NULL,
  cpf VARCHAR(14),
  telefone VARCHAR(20),
  email VARCHAR(255),
  comissao_percentual DECIMAL(5,2) DEFAULT 0,
  meta_mensal DECIMAL(12,2) DEFAULT 0,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Clientes PDV
CREATE TABLE public.pdv_customers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  cpf_cnpj VARCHAR(18),
  telefone VARCHAR(20),
  email VARCHAR(255),
  endereco_rua VARCHAR(255),
  endereco_numero VARCHAR(20),
  endereco_complemento VARCHAR(100),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf VARCHAR(2),
  endereco_cep VARCHAR(10),
  data_nascimento DATE,
  observacoes TEXT,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Entregadores
CREATE TABLE public.pdv_delivery_drivers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  telefone VARCHAR(20),
  veiculo_tipo VARCHAR(50),
  veiculo_placa VARCHAR(10),
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de Entregas
CREATE TABLE public.pdv_deliveries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES public.pdv_delivery_drivers(id) ON DELETE SET NULL,
  endereco_rua VARCHAR(255) NOT NULL,
  endereco_numero VARCHAR(20),
  endereco_complemento VARCHAR(100),
  endereco_bairro VARCHAR(100),
  endereco_cidade VARCHAR(100),
  endereco_uf VARCHAR(2),
  endereco_cep VARCHAR(10),
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  taxa_entrega DECIMAL(10,2) DEFAULT 0,
  data_prevista TIMESTAMP WITH TIME ZONE,
  data_entregue TIMESTAMP WITH TIME ZONE,
  status VARCHAR(50) DEFAULT 'pendente',
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Histórico de status das entregas
CREATE TABLE public.pdv_delivery_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  delivery_id UUID NOT NULL REFERENCES public.pdv_deliveries(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL,
  observacao TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Adicionar campos nas vendas existentes
ALTER TABLE public.sales 
ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.pdv_customers(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS salesperson_id UUID REFERENCES public.pdv_salespeople(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.pdv_branches(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS tipo_venda VARCHAR(20) DEFAULT 'balcao',
ADD COLUMN IF NOT EXISTS comissao_valor DECIMAL(10,2) DEFAULT 0;

-- Enable RLS
ALTER TABLE public.pdv_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_salespeople ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_delivery_drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdv_delivery_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for pdv_branches
CREATE POLICY "Users can view branches of their company" ON public.pdv_branches
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Admins can manage branches" ON public.pdv_branches
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo' AND role_cliente = 'cliente_admin')
);

-- RLS Policies for pdv_salespeople
CREATE POLICY "Users can view salespeople of their company" ON public.pdv_salespeople
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Admins can manage salespeople" ON public.pdv_salespeople
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo' AND role_cliente = 'cliente_admin')
);

-- RLS Policies for pdv_customers
CREATE POLICY "Users can view customers of their company" ON public.pdv_customers
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Users can manage customers of their company" ON public.pdv_customers
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

-- RLS Policies for pdv_delivery_drivers
CREATE POLICY "Users can view drivers of their company" ON public.pdv_delivery_drivers
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Admins can manage drivers" ON public.pdv_delivery_drivers
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo' AND role_cliente = 'cliente_admin')
);

-- RLS Policies for pdv_deliveries
CREATE POLICY "Users can view deliveries of their company" ON public.pdv_deliveries
FOR SELECT USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

CREATE POLICY "Users can manage deliveries of their company" ON public.pdv_deliveries
FOR ALL USING (
  company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo')
);

-- RLS Policies for pdv_delivery_history
CREATE POLICY "Users can view delivery history" ON public.pdv_delivery_history
FOR SELECT USING (
  delivery_id IN (
    SELECT id FROM public.pdv_deliveries WHERE company_id IN (
      SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo'
    )
  )
);

CREATE POLICY "Users can add delivery history" ON public.pdv_delivery_history
FOR INSERT WITH CHECK (
  delivery_id IN (
    SELECT id FROM public.pdv_deliveries WHERE company_id IN (
      SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'ativo'
    )
  )
);

-- Triggers for updated_at
CREATE TRIGGER update_pdv_branches_updated_at BEFORE UPDATE ON public.pdv_branches
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_salespeople_updated_at BEFORE UPDATE ON public.pdv_salespeople
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_customers_updated_at BEFORE UPDATE ON public.pdv_customers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_delivery_drivers_updated_at BEFORE UPDATE ON public.pdv_delivery_drivers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pdv_deliveries_updated_at BEFORE UPDATE ON public.pdv_deliveries
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Indexes para performance
CREATE INDEX idx_pdv_branches_company ON public.pdv_branches(company_id);
CREATE INDEX idx_pdv_salespeople_company ON public.pdv_salespeople(company_id);
CREATE INDEX idx_pdv_customers_company ON public.pdv_customers(company_id);
CREATE INDEX idx_pdv_deliveries_company ON public.pdv_deliveries(company_id);
CREATE INDEX idx_pdv_deliveries_status ON public.pdv_deliveries(status);
CREATE INDEX idx_pdv_deliveries_sale ON public.pdv_deliveries(sale_id);
CREATE INDEX idx_sales_customer ON public.sales(customer_id);
CREATE INDEX idx_sales_salesperson ON public.sales(salesperson_id);