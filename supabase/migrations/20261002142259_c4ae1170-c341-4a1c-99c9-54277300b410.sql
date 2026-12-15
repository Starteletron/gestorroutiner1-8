CREATE TABLE public.pdv_cash_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id uuid,
  device_id text,
  register_code text,
  opened_by uuid,
  closed_by uuid,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  opening_amount numeric NOT NULL DEFAULT 0,
  expected_amount numeric,
  counted_amount numeric,
  difference_amount numeric,
  status text NOT NULL DEFAULT 'aberto',
  notes text,
  client_operation_id text UNIQUE,
  close_operation_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.pdv_cash_sessions TO authenticated;
GRANT ALL ON public.pdv_cash_sessions TO service_role;
ALTER TABLE public.pdv_cash_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cash sessions select" ON public.pdv_cash_sessions FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "cash sessions insert" ON public.pdv_cash_sessions FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "cash sessions update" ON public.pdv_cash_sessions FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id)) WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE INDEX idx_pdv_cash_sessions_company ON public.pdv_cash_sessions(company_id, status);

CREATE TABLE public.pdv_cash_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.pdv_cash_sessions(id) ON DELETE SET NULL,
  branch_id uuid,
  device_id text,
  type text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  payment_method text DEFAULT 'dinheiro',
  sale_id uuid,
  reason text,
  created_by uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  client_operation_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.pdv_cash_movements TO authenticated;
GRANT ALL ON public.pdv_cash_movements TO service_role;
ALTER TABLE public.pdv_cash_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cash movements select" ON public.pdv_cash_movements FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));
CREATE POLICY "cash movements insert" ON public.pdv_cash_movements FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id));
CREATE INDEX idx_pdv_cash_movements_session ON public.pdv_cash_movements(session_id);

CREATE OR REPLACE FUNCTION public.pdv_cash_validate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'pdv_cash_movements' THEN
    IF NEW.type NOT IN ('sangria','suprimento','venda','ajuste','troco') THEN RAISE EXCEPTION 'Tipo de movimento inválido: %', NEW.type; END IF;
    IF NEW.amount < 0 THEN RAISE EXCEPTION 'Valor não pode ser negativo'; END IF;
  ELSE
    IF NEW.status NOT IN ('aberto','fechado') THEN RAISE EXCEPTION 'Status inválido'; END IF;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_pdv_cash_sessions_validate BEFORE INSERT OR UPDATE ON public.pdv_cash_sessions FOR EACH ROW EXECUTE FUNCTION public.pdv_cash_validate();
CREATE TRIGGER trg_pdv_cash_movements_validate BEFORE INSERT OR UPDATE ON public.pdv_cash_movements FOR EACH ROW EXECUTE FUNCTION public.pdv_cash_validate();