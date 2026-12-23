-- Corrige o erro do robô da Central SEFAZ:
-- "O campo não aceitou a competência 112026. Valor recebido: '12/0261'."
-- O robô espera a competência como MM/AAAA (ex.: "11/2026"); quando recebe MMAAAA
-- (ex.: "112026") ele fatia a string errado. As sincronizações manuais passam a ser
-- gravadas em sefaz_sync_jobs já no formato MM/AAAA, que é o que o robô lê.

CREATE OR REPLACE FUNCTION public.normalize_sefaz_competencia(p text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  d text;
BEGIN
  IF p IS NULL OR btrim(p) = '' THEN
    RETURN p;
  END IF;
  d := regexp_replace(p, '\D', '', 'g');
  -- MMAAAA (ex.: 112026) -> MM/AAAA (ex.: 11/2026)
  IF length(d) = 6 THEN
    RETURN substr(d, 1, 2) || '/' || substr(d, 3, 4);
  END IF;
  -- AAAAMM (ex.: 202611) -> MM/AAAA (ex.: 11/2026)
  IF length(d) = 8 THEN
    RETURN substr(d, 5, 2) || '/' || substr(d, 1, 4);
  END IF;
  RETURN p;
END;
$$;

CREATE OR REPLACE FUNCTION public.sefaz_sync_jobs_normalize_competencia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.competencia_inicial := public.normalize_sefaz_competencia(NEW.competencia_inicial);
  NEW.competencia_final := public.normalize_sefaz_competencia(NEW.competencia_final);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sefaz_sync_jobs_normalize_competencia ON public.sefaz_sync_jobs;
CREATE TRIGGER sefaz_sync_jobs_normalize_competencia
BEFORE INSERT OR UPDATE OF competencia_inicial, competencia_final
ON public.sefaz_sync_jobs
FOR EACH ROW
EXECUTE FUNCTION public.sefaz_sync_jobs_normalize_competencia();

-- Ajusta o histórico já gravado para o mesmo formato (MM/AAAA).
UPDATE public.sefaz_sync_jobs
SET competencia_inicial = public.normalize_sefaz_competencia(competencia_inicial),
    competencia_final = public.normalize_sefaz_competencia(competencia_final)
WHERE competencia_inicial ~ '^\d{6}$' OR competencia_final ~ '^\d{6}$';
