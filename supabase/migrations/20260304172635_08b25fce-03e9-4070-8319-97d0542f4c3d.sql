
-- Demands table
CREATE TABLE public.company_demands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('alta', 'media', 'baixa')),
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_andamento', 'concluido', 'cancelado')),
  categoria TEXT,
  prazo TIMESTAMPTZ,
  criado_por UUID NOT NULL REFERENCES auth.users(id),
  responsavel_id UUID REFERENCES public.company_members(id),
  concluido_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Demand comments table
CREATE TABLE public.demand_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  demand_id UUID NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  mensagem TEXT NOT NULL,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_company_demands_company ON public.company_demands(company_id);
CREATE INDEX idx_company_demands_responsavel ON public.company_demands(responsavel_id);
CREATE INDEX idx_demand_comments_demand ON public.demand_comments(demand_id);

-- Enable RLS
ALTER TABLE public.company_demands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demand_comments ENABLE ROW LEVEL SECURITY;

-- RLS for company_demands
-- Admins/internal can see all demands for accessible companies
CREATE POLICY "Internal users can manage demands"
ON public.company_demands FOR ALL TO authenticated
USING (is_admin(auth.uid()) OR is_internal_user(auth.uid()))
WITH CHECK (is_admin(auth.uid()) OR is_internal_user(auth.uid()));

CREATE POLICY "Client admins can manage company demands"
ON public.company_demands FOR ALL TO authenticated
USING (is_client_admin_of_company(auth.uid(), company_id))
WITH CHECK (is_client_admin_of_company(auth.uid(), company_id));

CREATE POLICY "Members can view own demands"
ON public.company_demands FOR SELECT TO authenticated
USING (responsavel_id IN (SELECT get_user_member_ids(auth.uid())));

CREATE POLICY "Members can update own demand status"
ON public.company_demands FOR UPDATE TO authenticated
USING (responsavel_id IN (SELECT get_user_member_ids(auth.uid())))
WITH CHECK (responsavel_id IN (SELECT get_user_member_ids(auth.uid())));

-- RLS for demand_comments
CREATE POLICY "Users can view comments on accessible demands"
ON public.demand_comments FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_id
    AND (
      is_admin(auth.uid())
      OR is_internal_user(auth.uid())
      OR is_client_admin_of_company(auth.uid(), d.company_id)
      OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
    )
  )
);

CREATE POLICY "Authenticated users can insert comments"
ON public.demand_comments FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.company_demands d
    WHERE d.id = demand_id
    AND (
      is_admin(auth.uid())
      OR is_internal_user(auth.uid())
      OR is_client_admin_of_company(auth.uid(), d.company_id)
      OR d.responsavel_id IN (SELECT get_user_member_ids(auth.uid()))
    )
  )
);

-- Updated at trigger
CREATE TRIGGER update_company_demands_updated_at
  BEFORE UPDATE ON public.company_demands
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable realtime for demands
ALTER PUBLICATION supabase_realtime ADD TABLE public.company_demands;
ALTER PUBLICATION supabase_realtime ADD TABLE public.demand_comments;
