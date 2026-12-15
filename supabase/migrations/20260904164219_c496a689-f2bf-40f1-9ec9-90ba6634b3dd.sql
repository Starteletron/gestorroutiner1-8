CREATE TABLE IF NOT EXISTS public.company_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox','production')),
  certificate_status text,
  certificate_type text,
  certificate_valid_until timestamptz,
  certificate_holder_name text,
  certificate_document text,
  certificate_uploaded_at timestamptz,
  certificate_last_validation_at timestamptz,
  certificate_message text,
  certificate_storage_path text,
  certificate_password_encrypted bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, environment)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_certificates TO authenticated;
GRANT ALL ON public.company_certificates TO service_role;

ALTER TABLE public.company_certificates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fiscal managers manage company certificates"
ON public.company_certificates FOR ALL TO authenticated
USING (public.can_manage_company_fiscal(auth.uid(), company_id))
WITH CHECK (public.can_manage_company_fiscal(auth.uid(), company_id));

CREATE OR REPLACE FUNCTION public.touch_company_certificates_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_company_certificates_updated_at ON public.company_certificates;
CREATE TRIGGER trg_company_certificates_updated_at
BEFORE UPDATE ON public.company_certificates
FOR EACH ROW EXECUTE FUNCTION public.touch_company_certificates_updated_at();

-- Copia o certificado atual para o ambiente em que foi enviado
INSERT INTO public.company_certificates (
  company_id, environment, certificate_status, certificate_type, certificate_valid_until,
  certificate_holder_name, certificate_document, certificate_uploaded_at,
  certificate_last_validation_at, certificate_message, certificate_storage_path,
  certificate_password_encrypted
)
SELECT id,
       CASE WHEN coalesce(certificate_environment, spedy_environment, 'sandbox') = 'production' THEN 'production' ELSE 'sandbox' END,
       certificate_status, certificate_type, certificate_valid_until, certificate_holder_name,
       certificate_document, certificate_uploaded_at, certificate_last_validation_at,
       certificate_message, certificate_storage_path, certificate_password_encrypted
FROM public.companies
WHERE certificate_uploaded_at IS NOT NULL OR certificate_status IS NOT NULL
ON CONFLICT (company_id, environment) DO NOTHING;

-- Mantém a cópia por ambiente sincronizada com os campos "ativos" da empresa
CREATE OR REPLACE FUNCTION public.sync_company_certificate_environment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old_env text := CASE WHEN coalesce(OLD.spedy_environment,'sandbox') = 'production' THEN 'production' ELSE 'sandbox' END;
  v_new_env text := CASE WHEN coalesce(NEW.spedy_environment,'sandbox') = 'production' THEN 'production' ELSE 'sandbox' END;
  v_row public.company_certificates%ROWTYPE;
BEGIN
  IF v_old_env IS DISTINCT FROM v_new_env THEN
    -- guarda o certificado do ambiente anterior
    INSERT INTO public.company_certificates AS cc (
      company_id, environment, certificate_status, certificate_type, certificate_valid_until,
      certificate_holder_name, certificate_document, certificate_uploaded_at,
      certificate_last_validation_at, certificate_message, certificate_storage_path,
      certificate_password_encrypted
    ) VALUES (
      OLD.id, v_old_env, OLD.certificate_status, OLD.certificate_type, OLD.certificate_valid_until,
      OLD.certificate_holder_name, OLD.certificate_document, OLD.certificate_uploaded_at,
      OLD.certificate_last_validation_at, OLD.certificate_message, OLD.certificate_storage_path,
      OLD.certificate_password_encrypted
    )
    ON CONFLICT (company_id, environment) DO UPDATE SET
      certificate_status = EXCLUDED.certificate_status,
      certificate_type = EXCLUDED.certificate_type,
      certificate_valid_until = EXCLUDED.certificate_valid_until,
      certificate_holder_name = EXCLUDED.certificate_holder_name,
      certificate_document = EXCLUDED.certificate_document,
      certificate_uploaded_at = EXCLUDED.certificate_uploaded_at,
      certificate_last_validation_at = EXCLUDED.certificate_last_validation_at,
      certificate_message = EXCLUDED.certificate_message,
      certificate_storage_path = EXCLUDED.certificate_storage_path,
      certificate_password_encrypted = EXCLUDED.certificate_password_encrypted;

    SELECT * INTO v_row FROM public.company_certificates WHERE company_id = NEW.id AND environment = v_new_env;

    NEW.certificate_status := v_row.certificate_status;
    NEW.certificate_type := v_row.certificate_type;
    NEW.certificate_valid_until := v_row.certificate_valid_until;
    NEW.certificate_holder_name := v_row.certificate_holder_name;
    NEW.certificate_document := v_row.certificate_document;
    NEW.certificate_uploaded_at := v_row.certificate_uploaded_at;
    NEW.certificate_last_validation_at := v_row.certificate_last_validation_at;
    NEW.certificate_message := v_row.certificate_message;
    NEW.certificate_storage_path := v_row.certificate_storage_path;
    NEW.certificate_password_encrypted := v_row.certificate_password_encrypted;
    NEW.certificate_environment := CASE WHEN v_row.company_id IS NULL THEN NULL ELSE v_new_env END;
  ELSIF (NEW.certificate_status, NEW.certificate_uploaded_at, NEW.certificate_valid_until,
         NEW.certificate_storage_path, NEW.certificate_password_encrypted, NEW.certificate_message)
        IS DISTINCT FROM
        (OLD.certificate_status, OLD.certificate_uploaded_at, OLD.certificate_valid_until,
         OLD.certificate_storage_path, OLD.certificate_password_encrypted, OLD.certificate_message)
  THEN
    INSERT INTO public.company_certificates AS cc (
      company_id, environment, certificate_status, certificate_type, certificate_valid_until,
      certificate_holder_name, certificate_document, certificate_uploaded_at,
      certificate_last_validation_at, certificate_message, certificate_storage_path,
      certificate_password_encrypted
    ) VALUES (
      NEW.id, CASE WHEN coalesce(NEW.certificate_environment, v_new_env) = 'production' THEN 'production' ELSE 'sandbox' END,
      NEW.certificate_status, NEW.certificate_type, NEW.certificate_valid_until,
      NEW.certificate_holder_name, NEW.certificate_document, NEW.certificate_uploaded_at,
      NEW.certificate_last_validation_at, NEW.certificate_message, NEW.certificate_storage_path,
      NEW.certificate_password_encrypted
    )
    ON CONFLICT (company_id, environment) DO UPDATE SET
      certificate_status = EXCLUDED.certificate_status,
      certificate_type = EXCLUDED.certificate_type,
      certificate_valid_until = EXCLUDED.certificate_valid_until,
      certificate_holder_name = EXCLUDED.certificate_holder_name,
      certificate_document = EXCLUDED.certificate_document,
      certificate_uploaded_at = EXCLUDED.certificate_uploaded_at,
      certificate_last_validation_at = EXCLUDED.certificate_last_validation_at,
      certificate_message = EXCLUDED.certificate_message,
      certificate_storage_path = EXCLUDED.certificate_storage_path,
      certificate_password_encrypted = EXCLUDED.certificate_password_encrypted;
  END IF;

  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_sync_company_certificate_environment ON public.companies;
CREATE TRIGGER trg_sync_company_certificate_environment
BEFORE UPDATE ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.sync_company_certificate_environment();