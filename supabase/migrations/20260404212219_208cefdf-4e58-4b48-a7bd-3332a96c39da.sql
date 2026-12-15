
-- Investment accounts per company
CREATE TABLE public.company_investments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'outro',
  saldo_inicial NUMERIC NOT NULL DEFAULT 0,
  saldo_atual NUMERIC NOT NULL DEFAULT 0,
  taxa_juros NUMERIC,
  data_inicio DATE NOT NULL DEFAULT CURRENT_DATE,
  data_vencimento DATE,
  instituicao TEXT,
  observacao TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_investments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members and internal can view investments"
  ON public.company_investments FOR SELECT TO authenticated
  USING (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Members and internal can insert investments"
  ON public.company_investments FOR INSERT TO authenticated
  WITH CHECK (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Members and internal can update investments"
  ON public.company_investments FOR UPDATE TO authenticated
  USING (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Members and internal can delete investments"
  ON public.company_investments FOR DELETE TO authenticated
  USING (
    public.is_member_of_company_or_parent(auth.uid(), company_id)
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE TRIGGER update_company_investments_updated_at
  BEFORE UPDATE ON public.company_investments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Investment movements (contributions, withdrawals, yields)
CREATE TABLE public.company_investment_movements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  investment_id UUID NOT NULL REFERENCES public.company_investments(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'aporte',
  valor NUMERIC NOT NULL,
  data_movimento DATE NOT NULL DEFAULT CURRENT_DATE,
  observacao TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_investment_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members and internal can view movements"
  ON public.company_investment_movements FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_investments ci
      WHERE ci.id = investment_id
      AND (
        public.is_member_of_company_or_parent(auth.uid(), ci.company_id)
        OR public.is_internal_user(auth.uid())
        OR public.is_admin(auth.uid())
      )
    )
  );

CREATE POLICY "Members and internal can insert movements"
  ON public.company_investment_movements FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.company_investments ci
      WHERE ci.id = investment_id
      AND (
        public.is_member_of_company_or_parent(auth.uid(), ci.company_id)
        OR public.is_internal_user(auth.uid())
        OR public.is_admin(auth.uid())
      )
    )
  );

CREATE POLICY "Members and internal can delete movements"
  ON public.company_investment_movements FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.company_investments ci
      WHERE ci.id = investment_id
      AND (
        public.is_member_of_company_or_parent(auth.uid(), ci.company_id)
        OR public.is_internal_user(auth.uid())
        OR public.is_admin(auth.uid())
      )
    )
  );

-- Trigger to auto-update saldo_atual on movement insert/delete
CREATE OR REPLACE FUNCTION public.update_investment_balance()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo IN ('aporte', 'rendimento') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo IN ('resgate') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(NEW.valor), updated_at = now() WHERE id = NEW.investment_id;
    ELSIF NEW.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + NEW.valor, updated_at = now() WHERE id = NEW.investment_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.tipo IN ('aporte', 'rendimento') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo IN ('resgate') THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual + ABS(OLD.valor), updated_at = now() WHERE id = OLD.investment_id;
    ELSIF OLD.tipo = 'ajuste' THEN
      UPDATE public.company_investments SET saldo_atual = saldo_atual - OLD.valor, updated_at = now() WHERE id = OLD.investment_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER update_investment_balance_on_movement
  AFTER INSERT OR DELETE ON public.company_investment_movements
  FOR EACH ROW EXECUTE FUNCTION public.update_investment_balance();
