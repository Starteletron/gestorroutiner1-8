
-- Table: Payment Recipients (destinatários de pagamento)
CREATE TABLE public.payment_recipients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  documento TEXT, -- CPF/CNPJ do destinatário
  tipo TEXT NOT NULL DEFAULT 'pessoa_fisica', -- pessoa_fisica, pessoa_juridica
  termos_busca TEXT[] NOT NULL DEFAULT '{}', -- termos para busca no extrato
  ativo BOOLEAN NOT NULL DEFAULT true,
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: Recipient Subcategories (subcategorias por destinatário)
CREATE TABLE public.recipient_subcategories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  recipient_id UUID NOT NULL REFERENCES public.payment_recipients(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, -- ex: Salário, Reembolso, Metas
  categoria_id UUID REFERENCES public.financial_categories(id),
  descricao TEXT,
  cor TEXT, -- cor para visual
  ordem INT NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.payment_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipient_subcategories ENABLE ROW LEVEL SECURITY;

-- RLS policies for payment_recipients
CREATE POLICY "Users can view payment_recipients of accessible companies"
  ON public.payment_recipients FOR SELECT TO authenticated
  USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Internal users can manage payment_recipients"
  ON public.payment_recipients FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()));

-- RLS policies for recipient_subcategories
CREATE POLICY "Users can view subcategories via recipient access"
  ON public.recipient_subcategories FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.payment_recipients pr
    WHERE pr.id = recipient_id
    AND public.can_access_company(auth.uid(), pr.company_id)
  ));

CREATE POLICY "Internal users can manage subcategories"
  ON public.recipient_subcategories FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.payment_recipients pr
      WHERE pr.id = recipient_id
      AND (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.payment_recipients pr
      WHERE pr.id = recipient_id
      AND (public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid()))
    )
  );

-- Indexes
CREATE INDEX idx_payment_recipients_company ON public.payment_recipients(company_id);
CREATE INDEX idx_recipient_subcategories_recipient ON public.recipient_subcategories(recipient_id);
