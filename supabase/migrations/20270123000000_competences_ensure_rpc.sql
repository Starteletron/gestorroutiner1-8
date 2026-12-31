-- Corrige o erro "new row violates row-level security policy for table competences"
-- ao abrir uma competência (mês) que ainda não existe.
-- As competências são globais (company_id IS NULL, ano_mes único). Antes, apenas
-- sócios-admin podiam inserir; usuários internos e clientes recebiam erro de RLS
-- ao navegar para um mês inexistente no seletor de competência.

-- 1) Função segura para obter ou criar a competência do mês
CREATE OR REPLACE FUNCTION public.ensure_competence(_ano_mes text)
RETURNS public.competences
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row public.competences;
BEGIN
  IF _ano_mes IS NULL OR _ano_mes !~ '^[0-9]{4}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'Competência inválida: %', _ano_mes;
  END IF;

  SELECT * INTO v_row FROM public.competences WHERE ano_mes = _ano_mes LIMIT 1;
  IF FOUND THEN
    RETURN v_row;
  END IF;

  BEGIN
    INSERT INTO public.competences (ano_mes) VALUES (_ano_mes) RETURNING * INTO v_row;
    RETURN v_row;
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO v_row FROM public.competences WHERE ano_mes = _ano_mes LIMIT 1;
    RETURN v_row;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_competence(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_competence(text) TO authenticated;

-- 2) Políticas de RLS: competências globais visíveis e criáveis por usuários autenticados
DROP POLICY IF EXISTS "Authenticated can view global competences" ON public.competences;
CREATE POLICY "Authenticated can view global competences"
  ON public.competences
  FOR SELECT
  TO authenticated
  USING (company_id IS NULL);

DROP POLICY IF EXISTS "Authenticated can create global competences" ON public.competences;
CREATE POLICY "Authenticated can create global competences"
  ON public.competences
  FOR INSERT
  TO authenticated
  WITH CHECK (company_id IS NULL);
