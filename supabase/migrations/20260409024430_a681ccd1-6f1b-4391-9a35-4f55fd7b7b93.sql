
-- Table to track advance payment confirmations from employees
CREATE TABLE public.advance_confirmations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.company_members(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.company_financial_transactions(id) ON DELETE CASCADE,
  valor NUMERIC NOT NULL,
  descricao TEXT,
  status VARCHAR NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado', 'negado')),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(transaction_id)
);

-- Enable RLS
ALTER TABLE public.advance_confirmations ENABLE ROW LEVEL SECURITY;

-- Employees can see their own confirmations
CREATE POLICY "Members can view own confirmations"
  ON public.advance_confirmations FOR SELECT
  USING (
    member_id IN (SELECT public.get_user_member_ids(auth.uid()))
    OR public.is_internal_user(auth.uid())
    OR public.is_admin(auth.uid())
  );

-- Internal users / admins can create confirmations
CREATE POLICY "Internal users can create confirmations"
  ON public.advance_confirmations FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid())
  );

-- Members can update their own (confirm/deny)
CREATE POLICY "Members can respond to own confirmations"
  ON public.advance_confirmations FOR UPDATE
  USING (
    member_id IN (SELECT public.get_user_member_ids(auth.uid()))
  )
  WITH CHECK (
    member_id IN (SELECT public.get_user_member_ids(auth.uid()))
  );

-- Internal users can also update
CREATE POLICY "Internal users can update confirmations"
  ON public.advance_confirmations FOR UPDATE
  USING (
    public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid())
  );

-- Trigger for updated_at
CREATE TRIGGER update_advance_confirmations_updated_at
  BEFORE UPDATE ON public.advance_confirmations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
