-- Histórico e auditoria do Gerenciador de Certificados Digitais
-- Preserva o histórico mesmo quando o certificado é substituído ou excluído.

CREATE TABLE IF NOT EXISTS public.certificate_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  certificate_id uuid,
  action text NOT NULL, -- inclusao | alteracao | renovacao | substituicao | exclusao | inativacao
  certificate_type text,
  certificate_valid_until date,
  certificate_value numeric,
  holder_name text,
  environment text,
  notes text,
  changed_by uuid,
  changed_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_certificate_history_company ON public.certificate_history(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_certificate_history_tenant ON public.certificate_history(tenant_id, created_at DESC);

ALTER TABLE public.certificate_history ENABLE ROW LEVEL SECURITY;

-- Isolamento por escritório (tenant) e por empresa acessível ao usuário
DROP POLICY IF EXISTS "certificate_history_tenant_isolation" ON public.certificate_history;
CREATE POLICY "certificate_history_tenant_isolation"
  ON public.certificate_history
  FOR ALL
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (tenant_id IS NOT NULL AND tenant_id = public.get_user_tenant_id(auth.uid()))
    OR public.is_responsible_for_company(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (tenant_id IS NOT NULL AND tenant_id = public.get_user_tenant_id(auth.uid()))
    OR public.is_responsible_for_company(auth.uid(), company_id)
  );

-- Registra automaticamente alterações de certificado feitas na tabela companies
CREATE OR REPLACE FUNCTION public.log_company_certificate_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action text;
  v_user_name text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.certificado_digital_vencimento IS NOT DISTINCT FROM OLD.certificado_digital_vencimento
       AND NEW.certificado_digital_tipo IS NOT DISTINCT FROM OLD.certificado_digital_tipo
       AND NEW.certificado_digital_valor IS NOT DISTINCT FROM OLD.certificado_digital_valor
       AND NEW.certificate_valid_until IS NOT DISTINCT FROM OLD.certificate_valid_until
       AND NEW.certificate_status IS NOT DISTINCT FROM OLD.certificate_status THEN
      RETURN NEW;
    END IF;
    IF OLD.certificado_digital_vencimento IS NOT NULL
       AND NEW.certificado_digital_vencimento IS NOT NULL
       AND NEW.certificado_digital_vencimento > OLD.certificado_digital_vencimento THEN
      v_action := 'renovacao';
    ELSIF OLD.certificado_digital_vencimento IS NOT NULL AND NEW.certificado_digital_vencimento IS NULL THEN
      v_action := 'exclusao';
    ELSIF OLD.certificado_digital_vencimento IS NULL AND NEW.certificado_digital_vencimento IS NOT NULL THEN
      v_action := 'inclusao';
    ELSE
      v_action := 'alteracao';
    END IF;
  ELSE
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.certificate_history (
    tenant_id, company_id, action, certificate_type, certificate_valid_until,
    certificate_value, changed_by, changed_by_name
  ) VALUES (
    NEW.tenant_id, NEW.id, v_action,
    COALESCE(NEW.certificado_digital_tipo, NEW.certificate_type),
    COALESCE(NEW.certificado_digital_vencimento, NEW.certificate_valid_until),
    NEW.certificado_digital_valor,
    auth.uid(), v_user_name
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_company_certificate_change ON public.companies;
CREATE TRIGGER trg_log_company_certificate_change
  AFTER UPDATE ON public.companies
  FOR EACH ROW
  EXECUTE FUNCTION public.log_company_certificate_change();
