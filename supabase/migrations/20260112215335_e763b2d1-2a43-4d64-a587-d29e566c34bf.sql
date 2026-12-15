-- Tabela de categorias de despesas/receitas
CREATE TABLE public.financial_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  icone VARCHAR(50),
  cor VARCHAR(20),
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de despesas fixas
CREATE TABLE public.company_fixed_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  categoria_id UUID REFERENCES public.financial_categories(id),
  descricao VARCHAR(255) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  ativo BOOLEAN DEFAULT true,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de transações financeiras
CREATE TABLE public.company_financial_transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  origem VARCHAR(50) NOT NULL CHECK (origem IN ('manual', 'imposto', 'parcelamento', 'despesa_fixa', 'extrato')),
  categoria_id UUID REFERENCES public.financial_categories(id),
  descricao VARCHAR(255) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  competencia VARCHAR(7) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'atrasado', 'cancelado')),
  reference_id UUID,
  reference_type VARCHAR(50),
  comprovante_url TEXT,
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de contas bancárias
CREATE TABLE public.company_bank_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  banco VARCHAR(100) NOT NULL,
  agencia VARCHAR(20),
  conta VARCHAR(30) NOT NULL,
  tipo_conta VARCHAR(20) DEFAULT 'corrente' CHECK (tipo_conta IN ('corrente', 'poupanca', 'investimento')),
  saldo_inicial DECIMAL(12,2) DEFAULT 0,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de extratos importados
CREATE TABLE public.company_bank_statements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bank_account_id UUID REFERENCES public.company_bank_accounts(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  data_transacao DATE NOT NULL,
  descricao TEXT NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  tipo_movimento VARCHAR(20) CHECK (tipo_movimento IN ('credito', 'debito')),
  categoria_sugerida_id UUID REFERENCES public.financial_categories(id),
  transaction_id UUID REFERENCES public.company_financial_transactions(id),
  classificado BOOLEAN DEFAULT false,
  hash_transacao VARCHAR(64),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.financial_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_fixed_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_bank_statements ENABLE ROW LEVEL SECURITY;

-- Políticas para financial_categories (usando user_type = 'internal')
CREATE POLICY "financial_categories_select"
ON public.financial_categories FOR SELECT TO authenticated USING (true);

CREATE POLICY "financial_categories_insert"
ON public.financial_categories FOR INSERT TO authenticated 
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "financial_categories_update"
ON public.financial_categories FOR UPDATE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "financial_categories_delete"
ON public.financial_categories FOR DELETE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

-- Políticas para company_fixed_expenses
CREATE POLICY "fixed_expenses_select"
ON public.company_fixed_expenses FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_fixed_expenses.company_id AND user_id = auth.uid())
);

CREATE POLICY "fixed_expenses_insert"
ON public.company_fixed_expenses FOR INSERT TO authenticated 
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "fixed_expenses_update"
ON public.company_fixed_expenses FOR UPDATE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

CREATE POLICY "fixed_expenses_delete"
ON public.company_fixed_expenses FOR DELETE TO authenticated 
USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal'));

-- Políticas para company_financial_transactions
CREATE POLICY "transactions_select"
ON public.company_financial_transactions FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

CREATE POLICY "transactions_insert"
ON public.company_financial_transactions FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

CREATE POLICY "transactions_update"
ON public.company_financial_transactions FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

CREATE POLICY "transactions_delete"
ON public.company_financial_transactions FOR DELETE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_financial_transactions.company_id AND user_id = auth.uid())
);

-- Políticas para company_bank_accounts
CREATE POLICY "bank_accounts_select"
ON public.company_bank_accounts FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

CREATE POLICY "bank_accounts_insert"
ON public.company_bank_accounts FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

CREATE POLICY "bank_accounts_update"
ON public.company_bank_accounts FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

CREATE POLICY "bank_accounts_delete"
ON public.company_bank_accounts FOR DELETE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_accounts.company_id AND user_id = auth.uid())
);

-- Políticas para company_bank_statements
CREATE POLICY "statements_select"
ON public.company_bank_statements FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

CREATE POLICY "statements_insert"
ON public.company_bank_statements FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

CREATE POLICY "statements_update"
ON public.company_bank_statements FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

CREATE POLICY "statements_delete"
ON public.company_bank_statements FOR DELETE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND user_type = 'internal')
  OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = company_bank_statements.company_id AND user_id = auth.uid())
);

-- Índices para performance
CREATE INDEX idx_transactions_company ON public.company_financial_transactions(company_id);
CREATE INDEX idx_transactions_competencia ON public.company_financial_transactions(competencia);
CREATE INDEX idx_transactions_status ON public.company_financial_transactions(status);
CREATE INDEX idx_fixed_expenses_company ON public.company_fixed_expenses(company_id);
CREATE INDEX idx_bank_statements_company ON public.company_bank_statements(company_id);
CREATE INDEX idx_bank_statements_hash ON public.company_bank_statements(hash_transacao);

-- Trigger para updated_at
CREATE TRIGGER update_financial_categories_updated_at
BEFORE UPDATE ON public.financial_categories
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_fixed_expenses_updated_at
BEFORE UPDATE ON public.company_fixed_expenses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_transactions_updated_at
BEFORE UPDATE ON public.company_financial_transactions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bank_accounts_updated_at
BEFORE UPDATE ON public.company_bank_accounts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Inserir categorias padrão
INSERT INTO public.financial_categories (nome, tipo, icone, cor) VALUES
('Vendas', 'receita', 'ShoppingCart', 'green'),
('Serviços', 'receita', 'Briefcase', 'green'),
('Investimentos', 'receita', 'TrendingUp', 'green'),
('Outras Receitas', 'receita', 'Plus', 'green'),
('Impostos', 'despesa', 'Receipt', 'red'),
('Parcelamentos', 'despesa', 'CreditCard', 'red'),
('Aluguel', 'despesa', 'Building', 'orange'),
('Salários', 'despesa', 'Users', 'orange'),
('Energia', 'despesa', 'Zap', 'yellow'),
('Água', 'despesa', 'Droplet', 'blue'),
('Internet/Telefone', 'despesa', 'Wifi', 'purple'),
('Contador', 'despesa', 'Calculator', 'gray'),
('Fornecedores', 'despesa', 'Truck', 'red'),
('Marketing', 'despesa', 'Megaphone', 'pink'),
('Manutenção', 'despesa', 'Wrench', 'brown'),
('Outras Despesas', 'despesa', 'Minus', 'gray');