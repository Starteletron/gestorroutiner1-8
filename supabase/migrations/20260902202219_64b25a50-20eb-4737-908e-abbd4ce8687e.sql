CREATE TABLE public.client_document_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id uuid,
  escopo text NOT NULL,
  destinatarios text[] NOT NULL DEFAULT '{}',
  quantidade integer NOT NULL DEFAULT 0,
  enviado_por uuid,
  enviado_em timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.client_document_emails TO authenticated;
GRANT ALL ON public.client_document_emails TO service_role;

ALTER TABLE public.client_document_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company users can view document emails"
ON public.client_document_emails FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Company users can log document emails"
ON public.client_document_emails FOR INSERT TO authenticated
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE INDEX idx_client_document_emails_company ON public.client_document_emails(company_id, competence_id);