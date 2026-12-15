-- Update check constraint to allow new types
ALTER TABLE financial_categories DROP CONSTRAINT financial_categories_tipo_check;
ALTER TABLE financial_categories ADD CONSTRAINT financial_categories_tipo_check 
  CHECK (tipo::text = ANY (ARRAY['receita','despesa','entrada','saida']::text[]));

-- Insert default entrada categories
INSERT INTO financial_categories (nome, tipo, icone, cor, ativo) VALUES
('Transferência Recebida', 'entrada', 'Banknote', 'blue', true),
('Empréstimo Recebido', 'entrada', 'Wallet', 'purple', true),
('Reembolso Recebido', 'entrada', 'CreditCard', 'cyan', true),
('Aporte de Sócio', 'entrada', 'TrendingUp', 'green', true),
('Devolução Recebida', 'entrada', 'Package', 'orange', true),
('Resgate de Aplicação', 'entrada', 'PiggyBank', 'yellow', true),
('Outras Entradas', 'entrada', 'Tag', 'gray', true),
-- Insert default saida categories
('Transferência Enviada', 'saida', 'Banknote', 'blue', true),
('Pagamento de Empréstimo', 'saida', 'Wallet', 'purple', true),
('Retirada de Sócio', 'saida', 'TrendingDown', 'red', true),
('Aplicação Financeira', 'saida', 'PiggyBank', 'yellow', true),
('Devolução Enviada', 'saida', 'Package', 'orange', true),
('Outras Saídas', 'saida', 'Tag', 'gray', true);