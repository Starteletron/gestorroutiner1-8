
-- Categorias padrão de despesas operacionais
CREATE TABLE public.expense_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  icone TEXT,
  tenant_id UUID REFERENCES public.tenants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read expense categories"
  ON public.expense_categories FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage expense categories"
  ON public.expense_categories FOR ALL
  USING (public.is_admin(auth.uid()));

-- Inserir categorias padrão (sem tenant_id = globais)
INSERT INTO public.expense_categories (nome, icone) VALUES
  ('Combustível', 'fuel'),
  ('Alimentação', 'utensils'),
  ('Material de Escritório', 'package'),
  ('Transporte', 'car'),
  ('Hospedagem', 'bed-double'),
  ('Manutenção', 'wrench'),
  ('Outros', 'ellipsis');

-- Adiantamentos mensais para funcionários
CREATE TABLE public.employee_advances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  valor NUMERIC NOT NULL CHECK (valor > 0),
  mes_referencia TEXT NOT NULL, -- formato YYYY-MM
  observacao TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(member_id, mes_referencia)
);

ALTER TABLE public.employee_advances ENABLE ROW LEVEL SECURITY;

-- Internos podem gerenciar adiantamentos da empresa
CREATE POLICY "Internal users can manage advances"
  ON public.employee_advances FOR ALL
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
  );

-- Funcionários podem ver seus próprios adiantamentos
CREATE POLICY "Members can view own advances"
  ON public.employee_advances FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM public.company_members WHERE user_id = auth.uid()
    )
  );

CREATE TRIGGER update_employee_advances_updated_at
  BEFORE UPDATE ON public.employee_advances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Despesas operacionais lançadas por funcionários
CREATE TABLE public.employee_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  categoria_id UUID REFERENCES public.expense_categories(id),
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL CHECK (valor > 0),
  data_despesa DATE NOT NULL DEFAULT CURRENT_DATE,
  comprovante_url TEXT,
  observacao TEXT,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'rejeitada')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.employee_expenses ENABLE ROW LEVEL SECURITY;

-- Funcionários podem ver e criar suas próprias despesas
CREATE POLICY "Members can view own expenses"
  ON public.employee_expenses FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM public.company_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can create own expenses"
  ON public.employee_expenses FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND member_id IN (
      SELECT id FROM public.company_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can update own pending expenses"
  ON public.employee_expenses FOR UPDATE
  USING (
    created_by = auth.uid()
    AND status = 'pendente'
  );

CREATE POLICY "Members can delete own pending expenses"
  ON public.employee_expenses FOR DELETE
  USING (
    created_by = auth.uid()
    AND status = 'pendente'
  );

-- Internos podem gerenciar todas as despesas
CREATE POLICY "Internal users can manage all expenses"
  ON public.employee_expenses FOR ALL
  USING (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
  );

CREATE TRIGGER update_employee_expenses_updated_at
  BEFORE UPDATE ON public.employee_expenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Índices
CREATE INDEX idx_employee_advances_member ON public.employee_advances(member_id);
CREATE INDEX idx_employee_advances_company ON public.employee_advances(company_id);
CREATE INDEX idx_employee_expenses_member ON public.employee_expenses(member_id);
CREATE INDEX idx_employee_expenses_company ON public.employee_expenses(company_id);
CREATE INDEX idx_employee_expenses_data ON public.employee_expenses(data_despesa);
