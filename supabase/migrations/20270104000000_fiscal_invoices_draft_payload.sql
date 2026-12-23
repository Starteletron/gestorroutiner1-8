-- Rascunho de nota fiscal: guarda os dados do formulário de emissão para
-- continuar depois, sem enviar nada à Spedy/SEFAZ.
ALTER TABLE public.fiscal_invoices
  ADD COLUMN IF NOT EXISTS draft_payload jsonb;

COMMENT ON COLUMN public.fiscal_invoices.draft_payload IS
  'Dados do formulário de emissão salvos como rascunho (status = draft).';

CREATE INDEX IF NOT EXISTS idx_fiscal_invoices_draft
  ON public.fiscal_invoices (company_id, status)
  WHERE status = 'draft';

-- Permite descartar rascunhos (notas que nunca foram enviadas ao órgão).
DROP POLICY IF EXISTS "Users with financial access can delete draft fiscal invoices" ON public.fiscal_invoices;
CREATE POLICY "Users with financial access can delete draft fiscal invoices"
  ON public.fiscal_invoices
  FOR DELETE
  USING (
    status = 'draft'
    AND (
      public.can_access_company_financials(auth.uid(), company_id)
      OR public.is_admin(auth.uid())
      OR public.is_internal_user(auth.uid())
    )
  );
