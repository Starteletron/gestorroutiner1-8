
CREATE TABLE public.company_unsolicited_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id uuid REFERENCES public.competences(id) ON DELETE SET NULL,
  competencia text NOT NULL,
  descricao text,
  numero_nota text,
  valor_total numeric(14,2),
  arquivo_url text NOT NULL,
  arquivo_nome text,
  data_emissao date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_company_unsolicited_invoices_company ON public.company_unsolicited_invoices(company_id);
CREATE INDEX idx_company_unsolicited_invoices_competencia ON public.company_unsolicited_invoices(competencia);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_unsolicited_invoices TO authenticated;
GRANT ALL ON public.company_unsolicited_invoices TO service_role;

ALTER TABLE public.company_unsolicited_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View unsolicited invoices for accessible companies"
ON public.company_unsolicited_invoices FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
  OR public.is_member_of_company_or_parent(auth.uid(), company_id)
);

CREATE POLICY "Admins and internal users can insert unsolicited invoices"
ON public.company_unsolicited_invoices FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);

CREATE POLICY "Admins and internal users can update unsolicited invoices"
ON public.company_unsolicited_invoices FOR UPDATE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
)
WITH CHECK (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);

CREATE POLICY "Admins and internal users can delete unsolicited invoices"
ON public.company_unsolicited_invoices FOR DELETE
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.is_internal_user(auth.uid())
);

CREATE TRIGGER update_company_unsolicited_invoices_updated_at
BEFORE UPDATE ON public.company_unsolicited_invoices
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
